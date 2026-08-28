## Why

Zapp can now verify iOS identity, register a bundle ID, and build/submit a binary — but has no way to set what App Store Connect actually shows shoppers: the app's name, subtitle, description, keywords, What's New text, category, and age rating, each of which can vary per locale. This change adds that, end to end across locales, populating FR-6's `store/ios/metadata/` layout for the first time and closing out most of FR-4's remaining bullets. Two FR-4/FR-7 items — content rights and the App Privacy data-collection declarations — turned out to have no corresponding operation anywhere in `asc`'s documented command surface (only a privacy-policy-*URL* field exists, not the structured data-type declarations Apple actually requires); this change deliberately leaves both as a documented manual step rather than inventing a workaround.

## What Changes

- Add local source-of-truth files under `store/ios/metadata/`: per locale (`store/ios/metadata/<locale>/app-info.json` for `{name, subtitle, privacyPolicyUrl}`, `store/ios/metadata/<locale>/version-info.json` for `{whatsNew, description, keywords, marketingUrl, supportUrl, promotionalText}` — the full real Version Localization field set), plus two app-level, locale-independent files: `store/ios/metadata/categories.json` (6 category/subcategory fields) and `store/ios/metadata/age-rating.json` (the full real 25-field age-rating questionnaire: 9 boolean content flags, 13 intensity flags, 3 regional/override flags).
- Add `zapp metadata plan`: validates the local files, in particular checking every category value against a live `asc app-categories list` lookup — Zapp never hardcodes or guesses a category string, the same "no guessed identifiers" discipline FR-3 already applies to bundle/package identifiers, now extended to store taxonomy values.
- Add `zapp metadata apply [--confirm]`: for each locale present locally, resolves a `CHECK → REUSE(update) | CREATE` decision against ASC's real localization records (matched by locale via `list`) and, when `--confirm` is passed, creates or updates the App Info Localization and Version Localization records to match. Also pushes categories and age rating as always-`UPDATE` app-level fields (they're fields on the app-info record created in `add-ios-bundle-id-resources`'s scope, not a separately creatable resource). Same dry-run-without-`--confirm` convention as `zapp apply`/`zapp build`/`zapp submit`.
- **Explicitly out of scope, documented as a manual step, not attempted**: content rights (no `asc` command exists) and App Privacy data-collection declarations (no `asc` command exists — only the unrelated privacy-policy-URL field, which this change does cover). Also out of scope: Android metadata, TestFlight/beta metadata, and App Store review/contact information.

## Capabilities

### New Capabilities
- `integrations/asc-metadata`: the adapter-level module wrapping the real `asc app-info-localizations`/`version-localizations`/`app-categories`/`app-infos`/`age-rating` commands.
- `metadata-locales`: the CLI-level `zapp metadata plan`/`zapp metadata apply` behavior — local file schema, live category validation, the per-locale CHECK→REUSE|CREATE model (the project's first real UPDATE-as-apply-new-content case), and the content-rights/App-Privacy non-goal stated explicitly so it reads as a verified gap, not an oversight.

### Modified Capabilities
(none)

## Impact

- New: `store/ios/metadata/` directory and file schema, `src/integrations/asc/metadata.ts`, `src/metadata/` (plan/apply orchestration), `src/cli/commands/metadata.ts`, new `zapp metadata plan`/`zapp metadata apply` CLI commands.
- Depends on `add-ios-bundle-id-resources`'s ASC adapter conventions and app-info-id-bearing app record (categories/age-rating attach to that same record), and reuses the `--confirm` mutation-safety pattern established by `zapp apply`/`zapp build`/`zapp submit`.
- Every flag used in this change was confirmed directly against `asc`'s per-feature docs (`docs/features/{app-info-localizations,version-localizations,app-infos,age-rating}.md` in the `tddworks/asc-cli` repo), not inferred from the top-level README's abbreviated examples — including `version-localizations update`'s full six content fields (`--whats-new`, `--description`, `--keywords`, `--marketing-url`, `--support-url`, `--promotional-text`) and `age-rating update`'s full 25-flag surface (9 boolean, 13 intensity, 3 override). `version-info.json`'s local schema now covers all six version-localization fields, and `age-rating.json`'s schema covers all 25 real fields — genuinely end-to-end, not the narrower three-field placeholder originally sketched before this verification pass.
