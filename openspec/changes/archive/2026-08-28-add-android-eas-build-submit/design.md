## Context

See `proposal.md` - Why for motivation. Unlike `add-android-metadata-locales` (which required deep independent verification of a different tool's real behavior), this change parameterizes an already-fully-verified pipeline — `add-ios-eas-build-submit` already confirmed `eas`'s real command flags and JSON response shape, and both are platform-independent by EAS's own design. The work here is almost entirely mechanical threading of a new parameter through an existing call chain.

## Goals / Non-Goals

**Goals:**
- `zapp build`/`zapp submit`/`zapp status` work identically for Android as they already do for iOS, via one new `--platform` flag.
- Zero behavior change for any existing invocation that doesn't pass `--platform` — `ios` stays the default.
- Per-platform state in `.publisher/eas-state.json` stays fully independent — no cross-platform default leakage.

**Non-Goals:**
- `--platform all` (both platforms in one command) — a real future enhancement, not required now.
- Any Android-specific `eas.json` validation or scaffolding.
- Re-verifying eas-cli's command surface or JSON shape — already confirmed platform-independent in `add-ios-eas-build-submit`.

## Decisions

- **`platform` becomes an explicit, required-with-default parameter on `startBuild`/`submitBuild`, not an inferred one.** Inferring platform from, say, which `eas.json` profile section exists would add real complexity (a profile can define both platforms) for no benefit — the CLI flag is already explicit and unambiguous, so the adapter layer should just receive it as a plain parameter, matching how `profile`/`buildId` are already passed explicitly rather than inferred.
- **`getBuildStatus`/`getSubmitStatus` do NOT gain a platform parameter.** A build/submission ID is already a unique, platform-resolving identifier on EAS's side (confirmed by the original change's `BuildFragment`/`SubmissionFragment` GraphQL source — the `platform` field lives *on* the fragment itself, not required as a lookup key) — adding an unnecessary parameter here would suggest a distinction that doesn't exist at the API level and create a footgun (passing the wrong platform for a real ID would be silently ignored or invite a mismatched-platform bug that has no reason to exist).
- **`ios` as the default for `--platform`, not a required flag.** This is a purely additive change to already-shipped, working commands — defaulting to the existing behavior means zero migration burden for `add-ios-eas-build-submit`'s own tests and any real usage that predates this change, versus a required flag which would be a breaking change for no functional benefit.
- **`.publisher/eas-state.json`'s `EasState` type already anticipated this** (`{ ios?: {...} }` was deliberately shaped per-platform in the original change, per its own design.md decision log, even though only `ios` existed yet) — adding `android?: {...}` alongside it is the change that shape was designed to accommodate, not a restructuring.

## Risks / Trade-offs

- [A caller might expect `--platform android` to also imply Android-specific defaults elsewhere (e.g. a different default profile name)] → Not in scope; `--profile` remains a separate, explicit flag on both commands, consistent with how iOS already works — `--platform` only changes which store the build/submission targets, nothing else.
- [Forgetting to pass `--platform android` on `submit`/`status` after a `--platform android` build silently falls back to iOS's recorded state] → Mitigated by each platform's state being read from a distinct, named section (`android` vs `ios`) rather than a single "last build" — "no recorded build for android" is a clear, distinct message from silently returning iOS's build ID, per the spec's explicit "platforms' recorded state is independent" scenario.

## Migration Plan

Purely additive. No existing `.publisher/eas-state.json` file needs migration — a file written before this change (containing only `{ ios: {...} }`) remains fully valid; `android` is simply absent until first used, exactly like a fresh `ios` section was before any build ever ran.
