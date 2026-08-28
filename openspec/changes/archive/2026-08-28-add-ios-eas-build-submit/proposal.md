## Why

`add-ios-bundle-id-resources` got an iOS bundle ID and (manually, when needed) an ASC app record in place, but Zapp still can't produce or ship the actual binary — the last two FR-4 bullets before store metadata: EAS build and EAS submit. This change adds `zapp build`/`zapp submit`/`zapp status`, reusing Phase 1's `eas whoami` auth check and following the same `--confirm`-gated mutation pattern `zapp apply` established, but for a materially different kind of operation: builds are long-running cloud jobs (minutes to hours), not instant resource creation, so triggering one and checking on it later have to be separate steps.

## What Changes

- Add `src/integrations/eas/build.ts` with four operations wrapping the real `eas` CLI: `startBuild` (mutating — `eas build -p ios -e <profile> --non-interactive --json --no-wait`), `getBuildStatus` (read-only — `eas build:view <buildId> --json`), `submitBuild` (mutating — `eas submit -p ios --id <buildId> --non-interactive --json --no-wait`), `getSubmitStatus` (read-only — `eas submit:view <submissionId> --json`).
- Add `zapp build [--profile <name>] [--confirm]`: without `--confirm`, a dry run reporting the platform/profile that would be built and the current EAS auth status, calling nothing. With `--confirm`, checks `eas whoami` first (BLOCKing with a clear message if not authenticated, same convention as ASC/GPC), then calls `startBuild` and returns immediately with the new build ID — it never waits for the build to finish.
- Add `zapp submit [--build-id <id>] [--profile <name>] [--confirm]`: same dry-run/`--confirm` shape, submitting a specific (or, if `--build-id` is omitted, the most recently recorded) build. Never waits for the submission to finish.
- Add `zapp status [--build-id <id>] [--submission-id <id>]`: read-only; polls current build/submission state via `getBuildStatus`/`getSubmitStatus`. With no IDs given, reports on the most recently recorded build and submission.
- Add `.publisher/eas-state.json`, a new persisted-state file (same directory and single-file-per-concern pattern as the existing `.publisher/app-facts.json` and `.publisher/manifest.json`) recording `{ ios: { lastBuildId?, lastSubmissionId? } }`, written by confirmed `zapp build`/`zapp submit` and read by `zapp submit`/`zapp status` when their own ID flags are omitted.

## Capabilities

### New Capabilities
- `integrations/eas-build`: the adapter-level module wrapping the four real `eas` build/submit/status commands, distinguishing read-only status lookups from the two mutating operations (mirrors how `integrations/asc` structures its read-only lookups vs. its mutating `createBundleId`).
- `build-submit`: the CLI-level `zapp build`/`zapp submit`/`zapp status` behavior — dry-run vs. `--confirm` semantics, the async (never-blocking) execution model, `.publisher/eas-state.json` persistence and its use for default IDs, and the EAS-auth-required BLOCK behavior.

### Modified Capabilities
(none — `integrations/eas-auth`'s existing "read-only EAS authentication status" scope is unchanged; this change calls its existing `checkEasAuth` unmodified rather than extending it)

## Impact

- New: `src/integrations/eas/build.ts`, `src/cli/commands/build.ts`, `src/cli/commands/submit.ts`, `src/cli/commands/status.ts`, `.publisher/eas-state.json` (new persisted-state file), new `zapp build`/`zapp submit`/`zapp status` CLI commands wired into `src/cli/index.ts`.
- Depends on `add-store-connectivity-planning`'s `checkEasAuth` (unmodified) and `add-ios-bundle-id-resources`'s `--confirm` mutation-safety convention (followed, not extended — this is a separate command family, not an extension of `zapp apply`).
- Out of scope: Android build/submit, `eas.json` profile scaffolding/validation (`eas build:configure` is not called — a missing profile surfaces as a real `eas` error, not a Zapp-side fix), any blocking/`--wait` execution mode, TestFlight group management, "what to test" metadata, and any other `eas build`/`eas submit` flag beyond the ones listed in this proposal.
