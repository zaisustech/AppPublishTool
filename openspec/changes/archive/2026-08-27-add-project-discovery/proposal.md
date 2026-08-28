## Why

Zapp's core principle is that the AI may reason but must never guess app identity, privacy facts, store resources, or workflow state. Every later workflow in the PRD (iOS publishing, Android publishing, screenshots, EAS build/submit) is identity-dependent or store-resource-dependent, so none of them can safely begin until there is a deterministic discovery layer that resolves real project facts, records evidence for them, and blocks when a fact cannot be verified. This change builds that foundation now, before any platform-specific workflow, so later changes can depend on `.publisher/app-facts.json` and `zapp doctor` output instead of re-deriving facts themselves.

## What Changes

- Add `zapp discover`, which inspects `package.json`, `app.json`, `app.config.*`, the resolved Expo config (`npx expo config --type public --json`), `eas.json`, iOS/Android native folders when present, source code, lock files, PRD/README, and Git history, and writes canonical app facts to `.publisher/app-facts.json` (schemaVersion, project info, per-platform `bundleIdentifier`/`packageName` each carrying `{value, status, evidence}`, capabilities, privacy, `analysis.understandingScore`).
- Fact values carry one of five states — `VERIFIED`, `INFERRED`, `UNKNOWN`, `CONFLICTED`, `NEEDS_USER_INPUT` — and `UNKNOWN` is always preferred over guessing. `ios.bundleIdentifier` / `android.package` are never derived from the app name; if an enabled platform lacks its identifier, discovery reports a blocker rather than inventing one.
- Add deterministic capability detection (push notifications, IAP, RevenueCat, React Native IAP, Apple auth, Google auth, location, camera, microphone, image picker, media library, analytics, crash reporting, advertising, account/login, backend/network usage), distinguishing dependency-installed vs. imported vs. configured vs. actually-used for each.
- Add a store-resource discovery model: before any mutation, every remote store resource is represented as `CHECK -> REUSE | CREATE | UPDATE | BLOCK`, exposing current state, desired state, proposed action, and source of identity. This change only defines and populates the model from local evidence (no remote store calls yet — those arrive with the iOS/Android publishing changes that consume this model).
- Add `zapp doctor`, checking project, Expo, Node, Git, ASC, GPC, EAS, authentication, iOS identity, Android identity, workflow, and store readiness, with informational scores that never override a hard blocker.
- Establish the source-of-truth precedence used whenever facts conflict: resolved Expo config > actual source code > package/dependency manifests > native config > EAS config > Git history > PRD > README > other docs > user assumptions.

## Capabilities

### New Capabilities
- `discovery/project-discovery`: `zapp discover` command, evidence collection across the listed project sources, and the canonical `.publisher/app-facts.json` schema and fact-state model.
- `discovery/capability-detection`: deterministic scanner producing capability evidence records with installed/imported/configured/used distinction.
- `discovery/store-resource-model`: the `CHECK -> REUSE | CREATE | UPDATE | BLOCK` resource model and its exposed current/desired state and identity-source fields, used by later platform workflows.
- `doctor`: `zapp doctor` environment/readiness diagnostic command and its scoring rules.

### Modified Capabilities
(none — this is the first change in this project; no existing specs to modify)

## Impact

- New CLI commands: `zapp discover`, `zapp doctor`.
- New modules under `src/discovery` (project/source/native/git inspection, capability scanner, evidence model) and `src/state` (or equivalent) for writing/reading `.publisher/app-facts.json`.
- Establishes the `.publisher/` runtime-state directory convention that all later changes will read from.
- No remote API integrations yet (ASC/GPC/EAS clients are out of scope here; `doctor` only checks for their local availability/configuration, per FR-15).
- Depended on by every future PRDv2 change (iOS publishing FR-4, Android publishing FR-5, screenshots FR-8–FR-11, EAS build/submit FR-14, and the skill suite in section 9), which must not proceed on identity-dependent actions without this change's facts and doctor output.
