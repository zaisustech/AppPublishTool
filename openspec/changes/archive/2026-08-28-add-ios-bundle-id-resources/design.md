## Context

See `proposal.md` - Why for motivation. This change extends `add-store-connectivity-planning`'s ASC adapter and `zapp plan` rather than replacing them, and is the first change in the project to perform a real mutation against an external tool. It also corrects a decision Phase 1 got wrong before the iris/cookie-auth constraint on ASC app-record creation was discovered.

## Goals / Non-Goals

**Goals:**
- Fix `zapp plan`'s iOS app-record decision (`CREATE` → `BLOCK`) so it stops claiming an automation that doesn't exist.
- Add real, working `CHECK → REUSE | CREATE` handling for ASC bundle IDs — the one iOS resource in this change's scope that genuinely is automatable.
- Introduce `zapp apply` as a thin, `--confirm`-gated execution layer over `zapp plan`'s existing evaluation, establishing the pattern later changes (Android resource creation once feasible, iOS metadata, etc.) will reuse.

**Non-Goals:**
- Automating ASC app-record creation via the iris/cookie-session API — explicitly rejected by the user; app-record creation stays a manual, `BLOCK`-reported step.
- Any of FR-4's other bullets (metadata, categories, age rating, privacy, screenshots upload, EAS build/submit, status tracking).
- A generic, reusable "mutation executor" abstraction for arbitrary future resource types — `zapp apply` in this change only knows about the one `CREATE`-able resource (bundle ID) it's built for. Generalizing is deferred until a second mutating resource type exists to design the abstraction against.

## Decisions

- **`runPlan`'s `PlatformPlan` gains an optional `bundleId` field, not a second top-level platform entry.** `{ bundleId?: { action: "REUSE" | "CREATE"; detail: string } }` alongside the existing `action`/`detail` (which stays the app-record decision). Alternative considered: model bundle ID and app record as two separate `PlatformPlan` entries (e.g. `platform: "ios-bundle-id"`) — rejected because they're not independent platforms, they're two resources of the same iOS platform; keeping them as one report entry with two decision fields matches how a user actually thinks about "the iOS side of this project" and keeps `report.platforms` iteration (already used by `doctor`/`plan` output) simple.
- **`zapp apply` calls `runPlan()` directly and adds one execution step; it does not duplicate CHECK logic.** `src/apply/index.ts` imports `runPlan` from `src/plan/index.ts`, and for each platform whose `bundleId.action === "CREATE"`, calls `createBundleId` only when invoked with `--confirm`. This is the literal "reuse, don't duplicate" requirement from the proposal — `zapp plan` and `zapp apply` share one evaluation function, so they cannot silently diverge.
- **`createBundleId` re-checks existence internally before creating (defense in depth).** Even though `zapp apply` only calls it when `runPlan` already said `CREATE`, `createBundleId` itself calls `checkBundleId` first and refuses to proceed if a matching bundle ID already exists by the time it runs — protecting any future caller (not just `apply`) from creating a duplicate on a stale decision (e.g. the bundle ID was registered by someone else between `plan` and `apply` running). This follows the project's existing "never create before checking existence" convention literally at the point of mutation, not just at the reporting layer above it.
- **Bundle ID's required `--name` comes from `AppFacts.project.name`.** `asc bundle-ids create` requires a human-readable `--name`; Zapp already has a verified project name in `.publisher/app-facts.json` (`project.name`, resolved during discovery) and does not invent one. Alternative considered: prompt the user for a name at apply time — rejected as an unnecessary manual step when a real, verified name is already on hand; a user who wants a different bundle-ID display name can rename it directly in ASC afterward, same as any other ASC-side edit Zapp doesn't manage.
- **`zapp apply`'s output explicitly marks executed vs. reported decisions**, e.g. prefixing an actually-mutated line with a distinct marker (`[created]`) versus the plain decision label used for `REUSE`/`BLOCK`/dry-run `CREATE` — directly satisfies the `apply` spec's "reports what it did, distinctly from what it only planned" requirement, and prevents the exact confusion `--dry-run` vs `--confirm` output could otherwise cause.
- **No new credential/auth work.** This change reuses `add-store-connectivity-planning`'s ASC credential and auth-check plumbing unchanged; `createBundleId` runs under the same API-key-authenticated `asc` session `checkAscAuth`/`findAscApp` already use.

## Risks / Trade-offs

- [A user might expect `zapp apply` to also create the ASC app record, since `zapp plan` used to (incorrectly) call that `CREATE`] → The corrected `BLOCK` message names the manual App Store Connect step explicitly, and `apply`'s spec has an explicit scenario ("Confirmed apply never attempts an unsupported creation") guaranteeing `apply` never silently tries and fails at this — the non-goal is documented, not silently omitted.
- [Bundle-ID creation is a real, live mutation against Apple's systems — a bug here has a real-world blast radius for the first time in this project] → Mitigated by: (a) `checkBundleId`'s pre-existence guard inside `createBundleId` itself, (b) `--confirm` being required (no accidental mutation from a bare `zapp apply`), (c) reusing the already-tested `runPlan` evaluation rather than a separate, apply-specific identity check.
- [Deriving the bundle ID's `--name` from `project.name` may not match what the user actually wants displayed in ASC] → Accepted for this change; it's a verified, non-guessed value (satisfies G3), and renaming a bundle ID's display name afterward is a normal, low-stakes ASC-side edit, not a blocking concern.

## Migration Plan

Behavior-correcting, not purely additive: any existing caller relying on `zapp plan` reporting `CREATE` for a missing iOS app record will see `BLOCK` instead after this change ships. This is called out as **BREAKING** in the proposal. No stored data format changes — `.publisher/app-facts.json` and `.publisher/manifest.json` are untouched; only `zapp plan`'s reported decision value changes for that one scenario.
