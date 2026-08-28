## Why

`add-ios-eas-build-submit` gave Zapp `zapp build`/`zapp submit`/`zapp status`, but hardcoded them to iOS (`-p ios` in two places in `src/integrations/eas/build.ts`, and no `--platform` concept anywhere in the stack above it). EAS itself is already fully cross-platform — `eas build`/`eas submit` both accept `-p android` as a real, already-verified flag value — so this change is mostly mechanical: parameterize the existing pipeline by platform rather than duplicating it, the same "extend, don't fork" approach `add-android-metadata-locales` took for `zapp metadata`.

## What Changes

- Add `--platform <ios|android>` to `zapp build`, `zapp submit`, and `zapp status`, defaulting to `ios` so any existing invocation without the flag keeps behaving exactly as before.
- Replace the two hardcoded `"-p", "ios"` occurrences in `src/integrations/eas/build.ts`'s `startBuild`/`submitBuild` with a `platform: "ios" | "android"` parameter; `getBuildStatus`/`getSubmitStatus` are unaffected (they look up by build/submission ID, which is already platform-agnostic on EAS's side).
- Thread `platform` through `src/build/index.ts` (`runBuild`), `src/submit/index.ts` (`runSubmit`), `src/status/index.ts` (`runStatus`), and the three CLI command files.
- Extend `.publisher/eas-state.json`'s `EasState` type with an `android?: { lastBuildId?; lastSubmissionId? }` section alongside the existing `ios?` one — additive, since the type was already structured per-platform. `zapp build --platform android --confirm` writes to `android.lastBuildId`; `zapp submit --platform android` (no explicit `--build-id`) reads `android.lastBuildId`; `zapp status --platform android` reports the `android` section. An in-flight Android build has zero effect on what `zapp status`'s default (iOS) reports, and vice versa.
- EAS-auth-required blocking, dry-run-without-`--confirm`, and the always-async (never `--wait`) execution model carry over unchanged — `checkEasAuth`/`eas whoami` is one login regardless of platform, so no new auth logic is needed, just the existing checks parameterized alongside everything else.

## Capabilities

### Modified Capabilities
- `integrations/eas-build`: its four requirements (build status lookup, starting a build, submission status lookup, submitting a build) become explicitly platform-parameterized (`ios`/`android`), with scenarios covering both.
- `build-submit`: its requirements (dry-run without `--confirm`, EAS-auth block, never-wait execution, persisted-state defaults, read-only status) extend to state the `--platform` flag, its `ios` default, and that `.publisher/eas-state.json`'s per-platform sections are independent of each other.

## Impact

- Modified: `src/integrations/eas/build.ts`, `src/build/index.ts`, `src/submit/index.ts`, `src/status/index.ts`, `src/state/easState.ts`, `src/cli/commands/{build,submit,status}.ts`, `src/cli/index.ts` (flag wiring).
- No new external tool or JSON-shape risk — the same eas-cli response shape (`id`/`status` at top level, already verified against `expo/eas-cli`'s `BuildFragment`/`SubmissionFragment` GraphQL source in `add-ios-eas-build-submit`) applies identically regardless of platform; not re-verified here since it was already confirmed to be platform-independent.
- Out of scope: `--platform all` (both platforms in one invocation), Android `eas.json` profile validation/scaffolding (same non-goal as iOS's excluded `eas build:configure`), any flag not already covered for iOS (Android has no TestFlight-equivalent flags on `eas build`/`eas submit`).
