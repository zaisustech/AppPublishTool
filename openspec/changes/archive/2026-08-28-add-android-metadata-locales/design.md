## Context

See `proposal.md` - Why for motivation. This change extends `metadata-locales` (a capability `add-ios-metadata-locales` created as iOS-only) to also cover Android, and adds a new `integrations/gpc-metadata` capability alongside the existing `integrations/asc-metadata`. It deliberately does not mirror iOS's design 1:1 — the two specialist tools work differently enough that copying the iOS shape would have meant reimplementing behavior `gpc` already provides, and getting the JSON parsing wrong the same way the iOS change initially did (before that bug was found and fixed) by assuming a response envelope that doesn't exist for this tool.

## Goals / Non-Goals

**Goals:**
- Let `zapp metadata plan`/`zapp metadata apply` cover both platforms in one invocation when both are enabled, without inventing Android-specific command names.
- Delegate as much as possible to `gpc metadata`'s own validate/push workflow rather than reimplementing local validation or a create-vs-update model — it already does both correctly for this tool.
- Use `gpc`'s real local file format as-is, not a Zapp-specific schema, since there is no benefit to inventing one when `gpc metadata pull`/`push`/`validate` already define and consume it.

**Non-Goals:**
- Content rating, Data Safety, ads declaration, app-access — no `gpc` operation exists for any of them; documented manual steps, not attempted.
- Images/screenshots — Zapp's own Phase 4 screenshot pipeline isn't wired to Play Console yet; a real, valuable follow-up, but not this change.
- Release tracks/rollout (`gpc tracks`/`gpc releases`) — Android's EAS-submit equivalent; a separate follow-up mirroring `add-ios-eas-build-submit`.
- `gpc metadata pull` — bootstrapping local files from existing Play Console content stays a manual step the user/agent runs directly; `zapp metadata plan`/`apply` validate and push, they don't generate.

## Decisions

- **No per-tool assumption carries over between ASC and GPC.** The iOS change assumed `asc`'s `{data:[...]}` envelope applied everywhere in that adapter and initially got it wrong for two functions written before that convention was confirmed; here, the opposite mistake was avoided by reading `gpc`'s actual `RenderJSON` source (`internal/output/output.go`) before writing any parsing code — confirmed bare `json.Marshal`, no envelope. Every future ASC/GPC (or new-tool) integration in this project should independently verify its own JSON shape rather than assuming consistency with a sibling integration, even one already verified.
- **`gpc metadata validate`/`push` are used directly instead of a hand-rolled per-locale CHECK model.** `gpc listings update` (which `push` calls internally, confirmed by reading `internal/cmd/metadata.go`) already upserts — fetching the existing listing, defaulting to empty on a 404, and applying only changed fields — so there is no REUSE-vs-CREATE distinction for Zapp to compute; asking "does this locale already exist" would be extra work that changes nothing about what gets called. This mirrors the project's "delegate to the specialist tool rather than reimplementing it" principle (PRD responsibility matrix) more literally here than anywhere else in the codebase so far.
- **No Zapp-side JSON schema, no `schemas/*.schema.json` file, for Android listing content.** iOS needed one because ASC's fields don't map to a pre-existing local file convention Zapp could just adopt. Android's local tree format is already fully specified by `gpc` itself (`internal/metadata/layout.go`'s `<dir>/<package>/listings/<locale>/{title.txt,...}` layout) — defining a parallel JSON schema for the same content would create two sources of truth for what "valid Android listing content" looks like, with `gpc metadata validate` as the only one that actually matters at apply time.
- **`zapp metadata plan`/`apply` detect Android's local tree by checking `store/android/metadata/<package>/` for existence, using the package name from `.publisher/app-facts.json`'s verified `android.package`.** This mirrors how iOS's portion is gated on `store/ios/metadata/` existing — a project without local Android metadata yet simply has nothing for that portion to report, not an error.
- **Android's apply-without-`--confirm` behavior is "validate only," not "no-op."** `gpc metadata push` itself refuses to run without `--confirm` (enforced by `gpc`, not Zapp), so there is no separate "would push X" preview to construct — `zapp metadata apply`'s dry-run output for Android is exactly what `zapp metadata plan` already reports, stated as such rather than duplicated with different wording.

## Risks / Trade-offs

- [Relying on `gpc metadata push`'s atomic whole-tree transaction means a single locale's issue can block every other locale in the same confirmed run] → This is `gpc`'s own behavior (one edit transaction for the whole push), not a Zapp design choice; `zapp metadata plan`'s pre-flight validation (same `gpc metadata validate` call, run before `apply --confirm`) is the intended way to catch this before attempting a push, consistent with the existing plan-before-apply pattern.
- [No local JSON schema means Zapp itself cannot pre-validate Android content before shelling out to `gpc`] → Accepted; `gpc metadata validate` already does real validation against real Play limits, offline, and re-implementing a parallel check would risk drifting out of sync with Play's actual (and Google-controlled, changeable) limits — better to have one validator than two that could disagree.
- [Two different local file conventions for iOS (JSON) vs Android (per-field .txt) under the same `store/` root could look inconsistent to a user editing both] → Accepted as the honest reflection of two genuinely different specialist tools with different existing conventions; forcing them into one shared format would mean Zapp inventing and maintaining a translation layer for at least one platform, which contradicts the "delegate to the specialist tool" principle this change otherwise follows closely.

## Migration Plan

Purely additive — no existing command's behavior changes for a project with no `store/android/metadata/` content; iOS's existing plan/apply behavior is untouched. `store/android/metadata/` is new and empty until a project starts adding listing content.
