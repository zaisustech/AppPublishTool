## 1. Project scaffolding

- [x] 1.1 Initialize the TypeScript CLI project (`package.json`, `tsconfig.json`, `bin/zapp.ts` entry point) and verify `npm run build` (or equivalent) succeeds with zero source files
- [x] 1.2 Add `src/discovery/`, `src/state/`, `src/cli/commands/`, and `schemas/` directories per design.md's module layout, and verify the directory structure matches PRD section 12
- [x] 1.3 Add `schemas/app-facts.schema.json` and `schemas/evidence.schema.json` capturing the fact shape from the project-discovery spec, and verify a sample fixture document validates against both schemas

## 2. Expo/project inspection

- [x] 2.1 Implement a resolver that invokes `npx expo config --type public --json` and parses `ios.bundleIdentifier` / `android.package`, and verify it returns correct values against a fixture project using `app.config.ts`
- [x] 2.2 Implement inspectors for `package.json`, `app.json`, `eas.json`, iOS/Android native folders, lock files, PRD/README, and Git history, and verify each inspector returns `UNKNOWN`/absent rather than throwing when its source file is missing
- [x] 2.3 Implement the fact-state model (`VERIFIED`/`INFERRED`/`UNKNOWN`/`CONFLICTED`/`NEEDS_USER_INPUT`) as a shared type used by every inspector, and verify unit tests cover all five states
- [x] 2.4 Implement source-of-truth conflict resolution using the precedence order (resolved Expo config > source > manifests > native config > EAS config > Git history > PRD > README > other docs > user assumptions), and verify a fixture with a README/source contradiction resolves to `CONFLICTED` with both evidence entries retained

## 3. Capability detection

- [x] 3.1 Implement dependency-installed detection from `package.json`/lockfiles for the required capability set (push, IAP, RevenueCat, React Native IAP, Apple auth, Google auth, location, camera, microphone, image picker, media library, analytics, crash reporting, advertising, account/login, backend/network), and verify against a fixture project with a known dependency set
- [x] 3.2 Implement import-detection (source scanning for capability-related imports) and verify it distinguishes installed-but-unimported from imported
- [x] 3.3 Implement configured-detection (native permission entries / plugin config) and verify it distinguishes imported-but-unconfigured from configured
- [x] 3.4 Implement used-detection (call-site evidence in application code) and verify a fixture with a fully wired capability reports all four evidence levels true
- [x] 3.5 Wire capability records into the `capabilities` section of `.publisher/app-facts.json` and verify output matches the capability-detection spec's schema

## 4. Store-resource model

- [x] 4.1 Implement the `CHECK -> REUSE | CREATE | UPDATE | BLOCK` resource model data structure (current state, desired state, proposed action, identity source) and verify unit tests cover all four proposed-action outcomes
- [x] 4.2 Implement identity validation that blocks before any remote query when an identifier is missing/malformed, and verify a fixture with an invalid identifier yields `BLOCK` with zero remote calls attempted
- [x] 4.3 Stub the remote-query extension point (documented "not yet checked" result) for later iOS/Android changes to implement, and verify calling `discover` alone performs no ASC/GPC/EAS network calls

## 5. `discover` command

- [x] 5.1 Wire inspectors, capability detection, and the store-resource model into `zapp discover`, writing `.publisher/app-facts.json`, and verify running it against a fixture Expo project produces a valid facts file
- [x] 5.2 Implement blocker reporting for a missing identifier on an enabled platform, and verify `discover` exits with a reported blocker (not a silent success) on a fixture missing `ios.bundleIdentifier`
- [x] 5.3 Add evidence auditability (each fact traceable to its source) and verify a spot-checked fact in the output names the file/command that produced it

## 6. `doctor` command

- [x] 6.1 Implement checks for project, Expo, Node, Git, ASC, GPC, EAS, authentication, iOS identity, Android identity, workflow, and store readiness, and verify each category reports a distinct pass/fail/unable-to-run result
- [x] 6.2 Implement the informational scoring model and verify a fixture with a hard blocker (e.g. missing bundle identifier) never reports overall status as "ready" regardless of score
- [x] 6.3 Verify `doctor` reuses the discovery fact/evidence model (not a separate ad hoc format) by confirming a blocker surfaced by `doctor` matches the corresponding `discover` fact record

## 7. Verification

- [x] 7.1 Run `discover` and `doctor` end-to-end against a real (non-fixture) Expo project and confirm `.publisher/app-facts.json` and the doctor report both reflect that project's actual configuration
- [x] 7.2 Confirm no test or manual run of `discover`/`doctor` in this change ever calls an ASC/GPC/EAS network endpoint
