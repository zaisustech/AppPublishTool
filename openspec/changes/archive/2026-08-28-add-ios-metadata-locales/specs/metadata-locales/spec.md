## Purpose

Gives Zapp local, editable source-of-truth files for iOS store-listing content across every locale an app supports, plus `zapp metadata plan`/`zapp metadata apply` to validate and push that content to App Store Connect — closing out FR-6's `store/ios/metadata/` layout and most of FR-4's remaining metadata bullets, while explicitly not attempting the two ASC declarations (content rights, App Privacy) that have no automatable path.

## ADDED Requirements

### Requirement: Local metadata files are the source of truth, organized per locale
The system SHALL store iOS store-listing content under `store/ios/metadata/`: one subdirectory per locale containing `app-info.json` (name, subtitle, privacy policy URL) and `version-info.json` (What's New, description, keywords, marketing URL, support URL, promotional text), plus two app-level files independent of locale — `categories.json` and `age-rating.json`.

#### Scenario: Multiple locales are independently editable
- **WHEN** `store/ios/metadata/en-US/` and `store/ios/metadata/fr-FR/` both exist with their own `app-info.json`/`version-info.json`
- **THEN** editing one locale's files has no effect on the other locale's content

### Requirement: Plan validates category values against a live ASC lookup
The system SHALL provide `zapp metadata plan`, which validates `store/ios/metadata/categories.json`'s values against a real, current category list fetched from ASC, rejecting any value not present in that list rather than accepting an invented or outdated one.

#### Scenario: Valid category passes
- **WHEN** `zapp metadata plan` runs with a `categories.json` whose values all appear in the live category list
- **THEN** the plan reports categories as valid

#### Scenario: Invalid category is rejected
- **WHEN** `zapp metadata plan` runs with a `categories.json` value that does not appear in the live category list
- **THEN** the plan reports it as invalid and names the bad value, before any ASC write is attempted

### Requirement: Plan is read-only except for the category-list lookup
The system SHALL perform `zapp metadata plan` without creating, updating, or deleting any ASC localization, category, or age-rating record — its only ASC interaction is the read-only category-list lookup.

#### Scenario: Plan performs no mutation
- **WHEN** `zapp metadata plan` is run
- **THEN** no App Info Localization, Version Localization, category, or age-rating write occurs

### Requirement: Apply resolves a per-locale CHECK -> REUSE(update) | CREATE decision
The system SHALL provide `zapp metadata apply`, which, for each locale present under `store/ios/metadata/`, checks whether ASC already has a localization record for that locale (via a real lookup matched by locale) and resolves to an update of the existing record or creation of a new one accordingly.

#### Scenario: Existing locale gets updated
- **WHEN** `zapp metadata apply --confirm` runs for a locale that already has ASC localization records
- **THEN** those records are updated with the local files' content, not duplicated

#### Scenario: New locale gets created
- **WHEN** `zapp metadata apply --confirm` runs for a locale present locally but absent from ASC
- **THEN** new App Info Localization and Version Localization records are created for that locale

### Requirement: Apply pushes categories and age rating as always-update operations
The system SHALL, when `zapp metadata apply --confirm` runs, update the app's existing category and age-rating fields from `categories.json`/`age-rating.json` — never treating either as a creatable resource, since both are fields on the app-info record that already exists once an ASC app record exists.

#### Scenario: Categories and age rating are updated together with locale content
- **WHEN** `zapp metadata apply --confirm` runs with valid `categories.json`/`age-rating.json` alongside per-locale content
- **THEN** the app-level category and age-rating fields are updated in the same confirmed run

### Requirement: Apply without --confirm performs no mutation
The system SHALL treat `zapp metadata apply` run without `--confirm` as a dry run: it reports every per-locale and app-level decision exactly as it would execute them, without creating or updating anything on ASC.

#### Scenario: Dry run reports decisions without mutating
- **WHEN** `zapp metadata apply` is run without `--confirm`
- **THEN** no ASC record is created or updated, and the output states what would happen for each locale and app-level field if `--confirm` were passed

### Requirement: Version-scoped content requires an existing editable ASC version
The system SHALL locate an existing, editable App Store version on ASC before creating or updating any Version Localization, and SHALL NOT create a new App Store version itself (version creation is a separate, not-yet-implemented FR-4 concern). When no editable version exists, the Version Localization portion of `zapp metadata apply` MUST report a clear block naming the missing prerequisite, while App Info Localization, category, and age-rating updates — none of which depend on a version — proceed independently.

#### Scenario: Editable version exists
- **WHEN** `zapp metadata apply --confirm` runs and ASC has an existing editable App Store version for the app
- **THEN** Version Localizations are created/updated against that version's ID

#### Scenario: No editable version exists
- **WHEN** `zapp metadata apply --confirm` runs and ASC has no editable App Store version
- **THEN** Version Localization updates are blocked with a clear message, while App Info Localization, category, and age-rating updates still proceed

### Requirement: Content rights and App Privacy declarations are explicitly out of scope
The system SHALL NOT attempt to set App Store Connect's content-rights declaration or App Privacy data-collection ("nutrition label") declarations through this capability, since no corresponding ASC operation exists in the tool this system uses — this omission MUST be documented as a known, verified gap requiring a manual App Store Connect step, not left unstated.

#### Scenario: No content-rights or privacy-declaration operation exists
- **WHEN** this capability's available operations are inspected
- **THEN** none of them set content rights or App Privacy data-collection declarations, and Zapp's own documentation states this is a manual step
