## Purpose

Provides the adapter-level operations for validating and applying an Android app's Play Console listing content, delegating to `gpc`'s own purpose-built offline-tree validate/push workflow rather than reimplementing local validation or a create-vs-update model Zapp doesn't need for this tool.

## ADDED Requirements

### Requirement: Metadata tree validation is read-only and entirely offline
The system SHALL validate a local Android metadata tree against Play's real content limits using `gpc metadata validate`, which makes zero calls to the Google Play Developer API — the operation MUST NOT require network access or Play Console credentials to run.

#### Scenario: Valid tree passes
- **WHEN** validation is run against a local tree with no issues
- **THEN** it reports success with no issues

#### Scenario: Invalid tree is rejected with specifics
- **WHEN** validation is run against a local tree with a field exceeding Play's limits
- **THEN** it reports the specific locale, field, and issue, without needing to contact Play Console

### Requirement: Response parsing assumes gpc's real bare-value JSON shape, not an envelope
The system SHALL parse `gpc` JSON output as the bare value it actually is (an array for list-shaped results, an object otherwise) — `gpc` does not wrap responses in a `{"data": [...]}` envelope the way `asc` does, confirmed by reading `gpc`'s own JSON-rendering source. Any parsing logic in this capability MUST NOT assume an envelope exists.

#### Scenario: List-shaped output parses as a bare array
- **WHEN** a `gpc` command whose output is conceptually a list returns its JSON
- **THEN** the parsed result is used directly as an array, with no `.data` unwrapping step

### Requirement: Applying the metadata tree is a single mutating operation, gated by gpc's own --confirm
The system SHALL apply a local Android metadata tree to Play Console using `gpc metadata push --confirm`, which atomically applies every locale's listing content in one Play Console edit transaction. This capability MUST NOT attempt to call `gpc metadata push` without `--confirm` — `gpc` itself refuses that combination, so there is no dry-run variant of this specific call to support; the dry-run behavior for this capability is validation (see above), not a no-op push.

#### Scenario: Confirmed push applies the whole tree atomically
- **WHEN** the apply operation is invoked against a valid local tree
- **THEN** every locale's listing content is applied to Play Console in one transaction, and the operation reports which locales were pushed

#### Scenario: Push is never attempted without confirmation
- **WHEN** this capability's apply operation is inspected
- **THEN** it has no code path that invokes `gpc metadata push` without `--confirm`

### Requirement: No local schema duplicates gpc's own local file format
The system SHALL treat `gpc`'s own local tree format (`<dir>/<package>/listings/<locale>/{title.txt, short_description.txt, full_description.txt, video.txt}`) as the source of truth for the local file layout, and MUST NOT define a competing Zapp-specific schema (e.g. a per-locale JSON file) for the same content.

#### Scenario: Local files match gpc's real format
- **WHEN** Android listing content is edited locally
- **THEN** it exists as the plain-text per-field files `gpc metadata pull`/`push`/`validate` themselves read and write, not a Zapp-invented JSON structure
