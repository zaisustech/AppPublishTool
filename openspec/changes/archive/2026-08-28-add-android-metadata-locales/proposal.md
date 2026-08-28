## Why

Phase 3 (Android) has only had Phase 1's read-only GPC checks so far — Zapp can verify a Play Console app exists but can't set anything about its listing. This change adds Android's first real Phase 3 slice: store-listing text content (title, short/full description, video URL) across every locale, via `zapp metadata plan`/`zapp metadata apply` — the same commands `add-ios-metadata-locales` just added, extended to also cover Android rather than duplicated into a parallel command family. The shape of this change is deliberately different from iOS's, because the real `gpc` tool works differently from `asc` in ways that were only findable by reading its actual Go source, not its README: no `{data:[...]}` response envelope, a single upsert operation instead of separate create/update, and — most significantly — a purpose-built `gpc metadata pull/push/validate` offline-tree workflow that already does most of what a hand-rolled CHECK/apply model would, so this change delegates to it directly instead of reimplementing it.

## What Changes

- Extend `zapp metadata plan` (currently iOS-only): when Android is enabled and `store/android/metadata/<package>/` exists, additionally runs `gpc metadata validate --app <package> --dir store/android/metadata` — entirely offline, zero API calls (confirmed against gpc's own source: `validate` only calls a local-file function) — and folds its issues into the same plan report as iOS's.
- Extend `zapp metadata apply [--confirm]`: without `--confirm`, Android's portion behaves like `plan` (validate only, since `gpc metadata push` requires `--confirm` itself and there is nothing else to preview). With `--confirm`, additionally runs `gpc metadata push --app <package> --dir store/android/metadata --confirm`, which applies the whole local listing tree inside one atomic Play Console edit transaction.
- Add `src/integrations/gpc/metadata.ts`: `validateMetadataTree` (read-only) and `pushMetadataTree` (mutating) — thin wrappers, no local JSON schema or CHECK/REUSE/CREATE modeling, because `gpc metadata validate`/`push` already do that validation and `gpc listings update`'s upsert semantics mean there's no create-vs-update branch to resolve.
- Local source of truth is `gpc`'s own real file format, used as-is (not a Zapp-invented schema): `store/android/metadata/<package>/listings/<locale>/{title.txt, short_description.txt, full_description.txt, video.txt}` — one flat text file per field, confirmed from `gpc`'s `internal/metadata/layout.go`.
- **Explicitly out of scope, documented as verified gaps or deferred follow-ups, not attempted**: content rating, Data Safety, ads declaration, and app-access instructions (no `gpc` command exists for any of these — grepped its full source, confirmed absent, same class of gap as iOS's content-rights/App-Privacy omission); images/screenshots (Zapp's own screenshot pipeline isn't wired to Play Console yet — a follow-up change); release tracks/rollout (Android's EAS-submit equivalent — a follow-up change mirroring `add-ios-eas-build-submit`); `gpc metadata pull` (bootstrapping from existing Play Console content stays a manual step, matching the "these commands validate, they don't generate" non-goal already established for iOS).

## Capabilities

### New Capabilities
- `integrations/gpc-metadata`: the two adapter operations, explicitly documenting `gpc`'s different JSON shape (bare value, no `{data:[...]}` envelope — the opposite of `asc`) and its real per-field `.txt` local file format, so a future reader doesn't assume tool conventions transfer between integrations.

### Modified Capabilities
- `metadata-locales`: extends the existing `zapp metadata plan`/`zapp metadata apply` requirements to cover Android's parallel path — validated via `gpc metadata validate`/`push` rather than Zapp's own JSON-schema validation, no CHECK→REUSE|CREATE branching (gpc's upsert already collapses it), and the content-rating/Data-Safety/ads-declaration/app-access/images/release-track non-goals stated explicitly.

## Impact

- New: `src/integrations/gpc/metadata.ts`.
- Modified: `src/metadata/plan.ts`, `src/metadata/apply.ts` (add the Android branch alongside the existing iOS ASC calls — one `zapp metadata plan`/`zapp metadata apply` run covers both platforms when both are enabled), `src/cli/commands/metadata.ts` (report Android's results alongside iOS's).
- Depends on `add-store-connectivity-planning`'s GPC tool/auth checks (`src/integrations/gpc/toolCheck.ts`/`auth.ts`, unmodified) and reuses its credential-resolution convention (stored service-account path).
- Does not touch `src/integrations/gpc/apps.ts`'s existing `findApp` (Phase 1's read-only Play Console app lookup) or `zapp plan`'s existing Android `BLOCK`-only app-record decision — both remain unchanged; this change only adds listing-content management for an app that already exists in Play Console.
