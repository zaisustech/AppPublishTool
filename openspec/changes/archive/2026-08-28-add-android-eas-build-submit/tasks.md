## 1. EAS adapter: parameterize by platform

- [x] 1.1 Change `startBuild`'s signature in `src/integrations/eas/build.ts` to accept `platform: "ios" | "android"`, replacing the hardcoded `"-p", "ios"` with `"-p", platform`, and verify unit tests cover both `"ios"` and `"android"` producing the correct `-p` arg
- [x] 1.2 Change `submitBuild`'s signature the same way, replacing its hardcoded `"-p", "ios"`, and verify unit tests cover both platforms
- [x] 1.3 Verify `getBuildStatus`/`getSubmitStatus` are unchanged (no platform parameter added) and existing tests still pass unmodified

## 2. `.publisher/eas-state.json`: add the Android section

- [x] 2.1 Extend `EasState` in `src/state/easState.ts` with `android?: { lastBuildId?: string; lastSubmissionId?: string }`, and verify a unit test covers writing/reading both `ios` and `android` sections independently in the same file
- [x] 2.2 Verify a fixture file containing only `{ ios: {...} }` (written before this change) still reads correctly with `android` simply undefined — no migration needed

## 3. Thread platform through orchestration

- [x] 3.1 Add a `platform: "ios" | "android"` option to `BuildOptions` in `src/build/index.ts` (default `"ios"`), pass it to `startBuild`, and write results to `.publisher/eas-state.json`'s matching platform section, and verify a fixture confirms an Android-confirmed build writes to `android.lastBuildId`, not `ios.lastBuildId`
- [x] 3.2 Add the same `platform` option to `SubmitOptions` in `src/submit/index.ts`; when `--build-id` is omitted, resolve the default from the matching platform's recorded state (not always `ios`), and verify a fixture confirms `platform: "android"` with no explicit build ID reads `android.lastBuildId`
- [x] 3.3 Add the same `platform` option to `StatusOptions` in `src/status/index.ts`; when IDs are omitted, resolve defaults from the matching platform's recorded state, and verify a fixture confirms `platform: "android"` reports the `android` section, not `ios`
- [x] 3.4 Verify a fixture with both an iOS and an Android build recorded confirms `zapp status` (default, no `--platform`) reports only iOS, and `--platform android` reports only Android — the two never leak into each other

## 4. CLI wiring

- [x] 4.1 Add `--platform <ios|android>` (default `ios`) to `zapp build`, `zapp submit`, and `zapp status` in `src/cli/index.ts`, and verify a fixture run confirms an unrecognized platform value is rejected with a clear error rather than silently falling through
- [x] 4.2 Update `src/cli/commands/{build,submit,status}.ts` to pass the platform through and include it in printed output (e.g. "Platform: android"), and verify a fixture run's output clearly states which platform was targeted

## 5. End-to-end verification

- [x] 5.1 Run `zapp build --platform android` (no `--confirm`) against a real project and confirm it reports auth status and the resolved profile for Android without starting a build
- [x] 5.2 Confirm no test or manual run in this change ever passes `--platform all` to `eas build`/`eas submit`, or `--wait`
- [x] 5.3 Re-run every existing `add-ios-eas-build-submit` test (or equivalent) with no `--platform` flag passed and confirm it still behaves exactly as before — the default-to-`ios` guarantee holds
