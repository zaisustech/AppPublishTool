## Context

See `proposal.md` - Why for motivation. This change extends the ASC adapter `add-ios-bundle-id-resources` started with metadata-specific operations, and reuses the `--confirm` mutation-safety convention `zapp apply`/`zapp build`/`zapp submit` already established. Every flag referenced below was confirmed against `asc`'s per-feature docs (`docs/features/{app-info-localizations,version-localizations,app-infos,age-rating}.md` in `tddworks/asc-cli`), not inferred from abbreviated top-level README examples — this change carries no "verify before implementation" open item the way `add-ios-eas-build-submit` did.

## Goals / Non-Goals

**Goals:**
- Give every locale an app supports independently editable local files for both app-level (name/subtitle/privacy-policy-URL) and version-level (What's New/description/keywords/marketing-support-promo) store content.
- Make category values impossible to get wrong — always validated against a live ASC lookup, never a value Zapp hardcodes.
- Populate FR-6's `store/ios/metadata/` layout for the first time with a concrete, real schema.

**Non-Goals:**
- Content rights and App Privacy data-collection declarations — no `asc` operation exists for either; documented as a manual step, not attempted.
- Creating a new App Store version — Version Localizations attach to an existing editable version; if none exists, that portion of `apply` blocks with a clear message rather than inventing version-creation logic that belongs to a separate FR-4 concern.
- Android metadata, TestFlight/beta metadata, review/contact information — out of scope for this iOS-metadata-only slice.

## Decisions

- **Full real field sets, not a narrowed placeholder.** `version-info.json` covers all six real Version Localization fields (`whatsNew`, `description`, `keywords`, `marketingUrl`, `supportUrl`, `promotionalText`); `age-rating.json` covers all 25 real fields (9 boolean, 13 intensity, 3 override). This directly answers the user's "end to end metadata locale support" request — a narrower schema would have meant re-doing this change later to add fields that were already documented and available now.
- **Editable-version lookup is read-only; version creation is explicitly not this change's job.** `add-ios-eas-build-submit` builds/submits a binary via EAS without ever touching an ASC "App Store version" record, and `add-ios-bundle-id-resources` never created one either — so there is currently no Zapp capability that creates an ASC version at all. Rather than quietly bolting version creation onto a metadata change (scope creep the user didn't ask for), `zapp metadata apply` requires one to already exist for the Version Localization portion specifically, and blocks that portion alone (not the whole command) when none is found — App Info Localization, categories, and age rating have no such dependency and proceed regardless.
- **Category validation happens in `plan`, re-validated again at `apply` time.** `zapp metadata plan` fetches the live category list and validates `categories.json` against it as a pre-flight check (mirroring `screenshots plan`'s evidence-checking role), but `zapp metadata apply --confirm`'s category-update call also re-validates immediately before writing (defense in depth, the same pattern `createBundleId` established for its own pre-creation existence guard) — a category value could theoretically become invalid between a `plan` run and a later `apply --confirm` run (unlikely, but cheap to guard against a live catalog changing).
- **Locale directory names are the source of truth for "which locales does this app support," not a separate locale list.** `store/ios/metadata/<locale>/` existing is what makes a locale "in scope" for `apply` — there's no separate `locales.json` enumerating them, avoiding two sources of truth that could drift (a locale directory present but not listed, or listed but not present).
- **`apply`'s per-locale CHECK is matched by locale string against ASC's live localization list, not by a locally-cached ID.** Each `apply --confirm` run re-fetches the current locale→localization-ID mapping from ASC (via the read-only list operations) rather than trusting a previously-recorded ID, so a locale localization deleted or recreated directly in ASC between runs is still handled correctly (update the current record, or create if genuinely absent) rather than referencing a stale ID.

## Risks / Trade-offs

- [A 25-field age-rating schema and a 6-field version-info schema are a lot of surface for a human to fill in correctly by hand] → Every field is optional at the local-file level (only provided fields are sent, matching ASC's own partial-update semantics) — a project can start with just a few fields and grow the file over time; `zapp metadata plan` validates what's present without demanding the rest.
- [Blocking only the Version Localization portion when no editable version exists, while letting App Info/categories/age-rating proceed, means a single `apply --confirm` run can partially succeed] → This is intentional and mirrors `zapp apply`'s existing "REUSE and BLOCK decisions are independent per resource" pattern; the output must make clear which parts succeeded and which were blocked, the same distinguishing-executed-from-blocked discipline already required of `zapp apply`.
- [Re-fetching ASC's locale/localization mapping on every `apply` run adds API calls compared to trusting a cached ID] → Accepted; correctness against a store a human might also be editing directly matters more here than saving a handful of read calls, and this mirrors `createBundleId`'s own defense-in-depth precedent.

## Migration Plan

Purely additive — no existing command's behavior changes, no existing file's schema changes. `store/ios/metadata/` is new and empty until a project starts adding locale directories.
