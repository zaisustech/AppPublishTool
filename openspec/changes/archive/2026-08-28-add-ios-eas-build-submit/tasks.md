## 1. Verify the real eas-cli JSON output shape

- [x] 1.1 Confirm the exact success-output field name(s) for `eas build -p ios -e <profile> --non-interactive --json --no-wait` and `eas submit -p ios --id <buildId> --non-interactive --json --no-wait` — either by running both against a real authenticated test EAS project, or by reading the relevant command source in the `expo/eas-cli` GitHub repo (`packages/eas-cli/src/commands/build/index.ts`, `packages/eas-cli/src/commands/submit.ts`) — and record the confirmed shape in a code comment at the parsing site, replacing design.md's "inferred, not confirmed" note
- [x] 1.2 Do the same for `eas build:view <buildId> --json` and `eas submit:view <submissionId> --json`'s status-field shape (e.g. what values a status field takes: in-progress, finished, errored, etc.)

## 2. EAS build/submit adapter

- [x] 2.1 Implement `src/integrations/eas/build.ts`'s `startBuild(profile, executor?)` wrapping `eas build -p ios -e <profile> --non-interactive --json --no-wait`, parsing the build ID defensively (checking the confirmed field name from task 1.1, falling back to a small set of plausible alternates), and verify a unit test covers successful parsing against the confirmed real shape
- [x] 2.2 Verify `startBuild` fails loudly (returns a clear error including the raw stdout) rather than silently returning an empty ID when no recognizable ID field is present in the response
- [x] 2.3 Implement `getBuildStatus(buildId, executor?)` wrapping `eas build:view <buildId> --json`, and verify unit tests cover a recognized build ID and an unrecognized one reported as "not found" rather than a generic failure
- [x] 2.4 Implement `submitBuild(buildId, profile, executor?)` wrapping `eas submit -p ios --id <buildId> --non-interactive --json --no-wait`, with the same defensive ID parsing and loud-failure behavior as `startBuild`, and verify unit tests cover successful parsing and a rejected submission (e.g. build not finished) reporting the real EAS error
- [x] 2.5 Implement `getSubmitStatus(submissionId, executor?)` wrapping `eas submit:view <submissionId> --json`, and verify unit tests mirror `getBuildStatus`'s found/not-found coverage
- [x] 2.6 Export all four from `src/integrations/eas/index.ts` alongside the existing `checkEasAuth` export

## 3. `.publisher/eas-state.json` persistence

- [x] 3.1 Add `src/state/easState.ts` (or extend `src/state/`) with `readEasState(root)`/`writeEasState(root, state)` for `{ ios: { lastBuildId?, lastSubmissionId? } }`, mirroring `src/state/appFacts.ts`'s read/write pattern, and verify a unit test covers write-then-read round-tripping and a missing-file read returning a sensible default (not throwing)
- [x] 3.2 Verify `.publisher/eas-state.json` is covered by the same `.publisher/` gitignore rule as `app-facts.json`/`manifest.json` (no new gitignore entry needed if the existing rule already covers the whole directory — confirm, don't assume)

## 4. `zapp build`

- [x] 4.1 Implement `src/cli/commands/build.ts`'s dry-run path (no `--confirm`): reports platform, resolved profile, and current EAS auth status via `checkEasAuth`, calling no mutating operation, and verify a fixture confirms zero calls to `startBuild`
- [x] 4.2 Implement the `--confirm` path: calls `checkEasAuth` first and BLOCKs with a clear message (no `startBuild` call) when not authenticated, and verify a fixture covers this block
- [x] 4.3 Implement the authenticated `--confirm` path calling `startBuild` and, on success, writing the new build ID to `.publisher/eas-state.json` via `writeEasState`, and verify a fixture confirms the file reflects the new `lastBuildId` afterward
- [x] 4.4 Verify `zapp build --confirm` returns (prints the build ID and exits) without polling or waiting on the build's status at all
- [x] 4.5 Wire `zapp build [--profile <name>] [--confirm]` into `src/cli/index.ts`

## 5. `zapp submit`

- [x] 5.1 Implement `src/cli/commands/submit.ts`'s dry-run path mirroring `zapp build`'s, reporting what would be submitted (including which build ID would be used — explicit `--build-id` or the recorded `lastBuildId`) without calling any mutating operation
- [x] 5.2 Implement the `--confirm` path's EAS-auth BLOCK, mirroring `zapp build`'s
- [x] 5.3 Implement `--build-id` resolution: use the flag if given, otherwise `readEasState(root).ios.lastBuildId`, and verify a fixture with no flag and no recorded state reports "no build known" rather than calling `submitBuild` with an undefined ID
- [x] 5.4 Implement the authenticated `--confirm` path calling `submitBuild` and, on success, writing the new submission ID to `.publisher/eas-state.json`'s `lastSubmissionId`, and verify a fixture confirms the file reflects it afterward
- [x] 5.5 Wire `zapp submit [--build-id <id>] [--profile <name>] [--confirm]` into `src/cli/index.ts`

## 6. `zapp status`

- [x] 6.1 Implement `src/cli/commands/status.ts` resolving `--build-id`/`--submission-id` from flags or, when omitted, `readEasState`'s recorded values, and verify a fixture with neither a flag nor recorded state reports "no build/submission known" for that resource rather than erroring unhelpfully
- [x] 6.2 Implement reporting via `getBuildStatus`/`getSubmitStatus` for whichever ID(s) were resolved, and verify a fixture with both IDs present reports both statuses
- [x] 6.3 Verify `zapp status` never calls `startBuild`/`submitBuild` under any argument combination
- [x] 6.4 Wire `zapp status [--build-id <id>] [--submission-id <id>]` into `src/cli/index.ts`

## 7. End-to-end verification

- [x] 7.1 Run `zapp build` (no `--confirm`) against a real project and confirm it reports auth status and the resolved profile without starting a build
- [x] 7.2 If a real authenticated EAS test project with a valid iOS build profile is available, run `zapp build --confirm` once, confirm `.publisher/eas-state.json` records the real build ID, then run `zapp status` and confirm it reports real status for that build — otherwise document in the PR/summary that this step was skipped and why
- [x] 7.3 Confirm no test or manual run in this change ever passes `--wait` to `eas build`/`eas submit`, and never targets `android`/`all` as the platform
