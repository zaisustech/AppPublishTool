## Context

See `proposal.md` - Why for motivation. This change extends the EAS integration Phase 1 started (`checkEasAuth` in `src/integrations/eas/auth.ts`) with real build/submit operations, and follows the `--confirm`-gated mutation pattern `add-ios-bundle-id-resources` established for `zapp apply` — but for a command family with a different execution shape (async cloud jobs, not instant CHECK→CREATE resource mutation), which is why it gets its own commands rather than folding into `apply`.

## Goals / Non-Goals

**Goals:**
- Let Zapp trigger a real iOS EAS build and a real EAS submission, and check on either later, without ever blocking the calling process for the job's real-world duration.
- Reuse Phase 1's EAS auth check unmodified — this change adds no new auth-checking logic.
- Establish `.publisher/eas-state.json` as the one place "which build/submission am I working with" is remembered, so an AI agent driving Zapp across multiple separate command invocations doesn't have to thread IDs through its own memory.

**Non-Goals:**
- Waiting/blocking mode (`eas build --wait` / `eas submit --wait`) — explicitly rejected; `zapp build`/`zapp submit` always use `--no-wait`.
- Android build/submit — iOS only in this change; `-p ios` is always passed explicitly.
- Scaffolding, validating, or repairing `eas.json` build/submit profiles — `eas build:configure` is never called; a missing/misconfigured profile surfaces as whatever real error `eas build`/`eas submit` returns.
- A generic multi-job history — `.publisher/eas-state.json` tracks only the single most recent build ID and most recent submission ID, not a full history (that's what `eas build:list`/`eas submit:list` are for, directly against EAS, if ever needed later).

## Decisions

- **`eas build --json`/`eas submit --json`'s exact success-output shape is not something I can verify without a real authenticated EAS account and project** (unlike `asc`/`gpc`, eas-cli's README documents flags but not full JSON response schemas inline). The `--id` flag's own description ("ID of the build to submit") strongly implies the returned field is named `id`, consistent with `eas build:view`/`eas submit:view`'s `[SUBMISSION_ID]`/`[BUILD_ID]` positional-argument naming — but this is an inference, not a confirmed fact. `startBuild`/`submitBuild` MUST parse defensively (checking a small set of plausible field names, the same pattern `findAscApp`/`findGpcApp` already use for uncertain third-party JSON shapes) and MUST fail loudly with the raw stdout included in the error detail if no recognizable ID field is found, rather than silently returning an empty/undefined ID that would corrupt `.publisher/eas-state.json`. Task 1 requires confirming the real shape (via `eas build --json --non-interactive --no-wait` against a real test project, or reading eas-cli's own source for the build command's JSON formatter) before this ships, not just trusting this assumption.
- **`.publisher/eas-state.json` is its own file, not folded into `app-facts.json` or `manifest.json`.** Matches the project's existing "one file per concern" pattern in `.publisher/` (facts vs. screenshot manifest are already separate); build/submission state is neither a discovered fact nor screenshot data, and giving it its own file means a later Android build/submit change can add `{ android: {...} }` alongside `{ ios: {...} }` without touching either existing file's schema.
- **`zapp status` takes explicit `--build-id`/`--submission-id` flags rather than being scoped to "the current build."** A user or agent may want to check on a specific past ID (e.g. one reported by `eas build:list` outside Zapp) without that ID being the "most recent" one Zapp itself recorded — explicit flags with a recorded-state fallback covers both cases; a purely implicit "current build" model would not.
- **Auth check happens only on the `--confirm` path, not the dry-run path.** A dry run's purpose is to report what *would* happen; it still reports current EAS auth status as part of that (per the proposal), but doesn't hard-BLOCK on it the way `--confirm` does, since a dry run has nothing to protect by blocking — this mirrors `zapp plan` reporting auth status without itself being blocked by it (the block happens on the resource decision, not on `plan` running at all).
- **No retry/backoff logic for the EAS calls themselves.** `startBuild`/`submitBuild`/`getBuildStatus`/`getSubmitStatus` each make exactly one `eas` invocation and report whatever it returns (success or the real error). Adding retry logic for a third-party cloud service's transient failures is a reasonable future enhancement but not required for this change's scope, and retrying a *mutating* call (`startBuild`/`submitBuild`) automatically would risk creating duplicate builds/submissions if the first attempt actually succeeded but the response was lost — out of scope until a real need and a safe idempotency story exist.

## Risks / Trade-offs

- [The assumed `id` field name in `eas build --json`/`eas submit --json` output could be wrong] → Mitigated by the defensive-parsing + loud-failure-with-raw-output requirement above, and by task 1's explicit real-verification step before the rest of the change is built on top of an unverified assumption.
- [A build/submission started via `zapp build`/`zapp submit --confirm` could fail *after* Zapp returns, silently, since Zapp never waits] → This is inherent to the async-by-design decision, not a defect; `zapp status` exists specifically so a user/agent can check back. The risk is accepted per the user's explicit choice of the non-blocking model.
- [`.publisher/eas-state.json` recording only the single most recent build/submission means an older in-flight build becomes unreachable via defaults once a newer one starts] → Accepted; a user who needs to track an older one can still pass its ID explicitly to `zapp status`. This is called out directly in the `zapp status` scenario for "no ID supplied."

## Migration Plan

Purely additive — no existing command's behavior changes, no existing `.publisher/` file's schema changes. `.publisher/eas-state.json` is a new file created on first confirmed `zapp build`/`zapp submit`; its absence is a normal, expected state for any project that hasn't run either yet.
