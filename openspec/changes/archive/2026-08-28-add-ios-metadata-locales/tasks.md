## 1. Local metadata file schema

- [x] 1.1 Define and document the `store/ios/metadata/<locale>/app-info.json` schema (`name`, `subtitle`, `privacyPolicyUrl`, all optional) and add a JSON schema file under `schemas/`, and verify a fixture file validates against it
- [x] 1.2 Define `store/ios/metadata/<locale>/version-info.json`'s schema (`whatsNew`, `description`, `keywords`, `marketingUrl`, `supportUrl`, `promotionalText`, all optional) with a matching JSON schema, and verify a fixture validates
- [x] 1.3 Define `store/ios/metadata/categories.json`'s schema (`primaryCategory`, `primarySubcategoryOne`, `primarySubcategoryTwo`, `secondaryCategory`, `secondarySubcategoryOne`, `secondarySubcategoryTwo`, all optional) with a matching JSON schema, and verify a fixture validates
- [x] 1.4 Define `store/ios/metadata/age-rating.json`'s schema covering all 25 real fields (9 boolean: `advertising`, `gambling`, `healthOrWellness`, `lootBox`, `messagingAndChat`, `parentalControls`, `ageAssurance`, `unrestrictedWebAccess`, `userGeneratedContent`; 13 intensity enums: `alcoholTobaccoDrugs`, `contests`, `gamblingSimulated`, `gunsWeapons`, `medicalTreatment`, `profanity`, `sexualContentGraphic`, `sexualContent`, `horrorFear`, `matureSuggestive`, `violenceCartoon`, `violenceRealisticProlonged`, `violenceRealistic`; 3 overrides: `kidsAgeBand`, `ageRatingOverride`, `koreaAgeRatingOverride`, each with its real enum values) with a matching JSON schema, and verify a fixture validates

## 2. ASC metadata adapter — App Info Localizations

- [x] 2.1 Implement `src/integrations/asc/metadata.ts`'s `listAppInfoLocalizations(appInfoId, executor?)` wrapping `asc app-info-localizations list --app-info-id <id> --output json`, and verify a unit test covers a fixture response
- [x] 2.2 Implement `createAppInfoLocalization(appInfoId, locale, appInfo, executor?)` wrapping `asc app-info-localizations create --app-info-id <id> --locale <locale> --name <name>`, and `updateAppInfoLocalization(localizationId, appInfo, executor?)` wrapping `asc app-info-localizations update --localization-id <id> [--name] [--subtitle] [--privacy-policy-url]` (only provided fields passed as flags), and verify unit tests cover both

## 3. ASC metadata adapter — Version Localizations and editable-version lookup

- [x] 3.1 Implement `findEditableVersion(appId, executor?)` wrapping `asc versions list --app-id <id> --output json`, identifying a version in an editable state, and verify unit tests cover a found and a not-found case, confirming it never calls `asc versions create`
- [x] 3.2 Implement `listVersionLocalizations(versionId, executor?)` wrapping `asc version-localizations list --version-id <id> --output json`, and verify a unit test
- [x] 3.3 Implement `createVersionLocalization(versionId, locale, executor?)` wrapping `asc version-localizations create --version-id <id> --locale <locale>`, and `updateVersionLocalization(localizationId, versionInfo, executor?)` wrapping `asc version-localizations update --localization-id <id> [--whats-new] [--description] [--keywords] [--marketing-url] [--support-url] [--promotional-text]` (only provided fields), and verify unit tests cover both, including a partial-update case with only some fields set

## 4. ASC metadata adapter — categories and age rating

- [x] 4.1 Implement `listCategories(platform, executor?)` wrapping `asc app-categories list --platform IOS --output json` (read-only), and verify a unit test covers parsing a fixture category list
- [x] 4.2 Implement `updateCategories(appInfoId, categories, executor?)` wrapping `asc app-infos update --app-info-id <id> [--primary-category] [--primary-subcategory-one] [--primary-subcategory-two] [--secondary-category] [--secondary-subcategory-one] [--secondary-subcategory-two]` (only provided fields), re-validating every provided value against `listCategories` immediately before writing (defense in depth), and verify unit tests cover a valid update and a rejected update for a value not in the live list
- [x] 4.3 Implement `getAgeRating(appInfoId, executor?)` wrapping `asc age-rating get --app-info-id <id> --output json` (read-only, to obtain the declaration ID for updates), and `updateAgeRating(declarationId, ageRating, executor?)` wrapping `asc age-rating update --declaration-id <id> [...the 25 real flags, kebab-cased, only provided fields]`, and verify unit tests cover a partial update touching only a few fields

## 5. `zapp metadata plan`

- [x] 5.1 Implement `src/metadata/plan.ts` reading every `store/ios/metadata/<locale>/` directory present and validating each `app-info.json`/`version-info.json` against their schemas, and verify a fixture with a malformed file is reported clearly
- [x] 5.2 Implement `categories.json` validation against a live `listCategories` lookup, rejecting any value absent from the real list and naming it, and verify a fixture with an invalid category is rejected before any other ASC call is made
- [x] 5.3 Verify `zapp metadata plan` makes no ASC call other than the category-list lookup — assert via a test double that no localization/age-rating operation is ever invoked
- [x] 5.4 Wire `zapp metadata plan` into `src/cli/index.ts`

## 6. `zapp metadata apply`

- [x] 6.1 Implement `src/metadata/apply.ts`'s per-locale resolution: for each local locale directory, fetch ASC's current App Info Localization and Version Localization lists, match by locale, and resolve `REUSE(update)` or `CREATE` independently for each of the two localization types, and verify fixtures cover both outcomes for both types
- [x] 6.2 Implement the editable-version dependency: call `findEditableVersion` before any Version Localization write; if none is found, block only the Version Localization portion (reporting a clear message) while App Info Localization/category/age-rating updates still proceed, and verify a fixture confirms partial success in this scenario
- [x] 6.3 Implement category/age-rating application using `updateCategories`/`updateAgeRating`, and verify a fixture confirms both are applied in the same confirmed run as locale content
- [x] 6.4 Implement the dry-run path (no `--confirm`): reports every per-locale and app-level decision without calling any mutating operation, and verify a fixture confirms zero mutating calls
- [x] 6.5 Implement the `--confirm` path executing the resolved decisions, and verify a fixture confirms the right create/update calls happen for a mix of new and existing locales
- [x] 6.6 Implement output that distinguishes executed from blocked/reported outcomes per locale and per app-level field, following the same convention `zapp apply`'s output already established, and verify a fixture with a mixed outcome (some locales updated, Version Localization blocked for lack of an editable version) shows each clearly
- [x] 6.7 Wire `zapp metadata apply [--confirm]` into `src/cli/index.ts`

## 7. End-to-end verification

- [x] 7.1 Run `zapp metadata plan` against a real project with a `store/ios/metadata/` fixture and confirm category validation reflects real ASC category values (requires ASC auth) — otherwise document in the summary that this step was skipped and why
- [x] 7.2 Confirm no test or manual run in this change ever calls `asc versions create`, or any content-rights/App-Privacy-related command (none exist, but assert no such call is attempted)
- [x] 7.3 Confirm `zapp metadata plan`/`zapp metadata apply` (without `--confirm`) never write to `store/ios/metadata/` themselves — these commands read and validate local files, they don't generate them (scaffolding, if ever added, is a separate concern)
