## Purpose

Provides the adapter-level operations for reading and writing App Store Connect's per-locale and app-level store-listing metadata — App Info Localizations, Version Localizations, categories, and age rating — the pieces of a store listing shoppers actually see.

## ADDED Requirements

### Requirement: App Info Localization lookup is read-only and keyed by app-info ID
The system SHALL list the existing App Info Localization records (name, subtitle, privacy policy URL per locale) for a given app-info ID using only a read operation.

#### Scenario: Localizations found
- **WHEN** a lookup is run for an app-info ID with existing locale records
- **THEN** the lookup reports each existing locale and its current name/subtitle

### Requirement: App Info Localization creation and update are mutating operations
The system SHALL provide operations to create a new App Info Localization for a locale that doesn't yet have one, and to update an existing one's name, subtitle, and/or privacy policy URL.

#### Scenario: Create for a new locale
- **WHEN** creation is invoked for a locale with no existing App Info Localization record
- **THEN** ASC gets a new localization record for that locale with the given name

#### Scenario: Update for an existing locale
- **WHEN** update is invoked for a locale that already has an App Info Localization record
- **THEN** ASC's existing record for that locale is updated with only the fields provided

### Requirement: Finding an editable version is read-only and never creates one
The system SHALL provide a read-only operation that lists an app's existing App Store versions and identifies one in an editable state, using `asc versions list`. This operation MUST NOT create a new version under any circumstance — version creation belongs to a separate, not-yet-implemented capability.

#### Scenario: Editable version found
- **WHEN** the operation runs for an app with an existing editable version
- **THEN** it reports that version's ID

#### Scenario: No editable version found
- **WHEN** the operation runs for an app with no editable version
- **THEN** it reports none found, without creating one

### Requirement: Version Localization lookup is read-only and keyed by version ID
The system SHALL list the existing Version Localization records (What's New, description, keywords, marketing URL, support URL, promotional text per locale) for a given App Store version ID using only a read operation.

#### Scenario: Version localizations found
- **WHEN** a lookup is run for a version ID with existing locale records
- **THEN** the lookup reports each existing locale's current content fields

### Requirement: Version Localization creation and update are mutating operations
The system SHALL provide operations to create a new Version Localization for a locale that doesn't yet have one, and to update an existing one's What's New, description, keywords, marketing URL, support URL, and/or promotional text.

#### Scenario: Create for a new locale
- **WHEN** creation is invoked for a locale with no existing Version Localization record
- **THEN** ASC gets a new localization record for that locale

#### Scenario: Update for an existing locale
- **WHEN** update is invoked for a locale that already has a Version Localization record
- **THEN** ASC's existing record for that locale is updated with only the fields provided

### Requirement: Category values are validated against a live ASC lookup, never guessed
The system SHALL provide a read-only operation that lists ASC's actual current category and subcategory values, and every category value the system writes elsewhere MUST have come from that lookup — the system MUST NOT hardcode or invent a category value.

#### Scenario: Real category list is fetched
- **WHEN** the category-list operation runs
- **THEN** it reports ASC's real current set of category and subcategory IDs, not a value baked into Zapp

#### Scenario: An unrecognized category value is rejected before being sent to ASC
- **WHEN** a category value not present in the live category list is about to be written
- **THEN** the write is rejected before any call to update the app-info record, naming the invalid value

### Requirement: Category and age-rating updates are always-update operations on an existing record
The system SHALL update the primary/secondary category fields and the age-rating declaration fields on an app's existing App Info record — both attach to a record that already exists once an ASC app record exists (per `add-ios-bundle-id-resources`), so neither operation ever creates a new resource.

#### Scenario: Category update
- **WHEN** a category update is invoked with a validated primary category (and optional subcategories/secondary category)
- **THEN** the app's existing App Info record's category fields are updated

#### Scenario: Age-rating update
- **WHEN** an age-rating update is invoked with one or more of the declaration's boolean, intensity, or override fields
- **THEN** only the provided fields on the app's existing age-rating declaration are changed, matching ASC's own partial-update (PATCH) behavior
