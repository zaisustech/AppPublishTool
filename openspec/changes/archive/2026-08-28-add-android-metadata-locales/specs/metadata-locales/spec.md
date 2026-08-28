## ADDED Requirements

### Requirement: Plan validates the Android metadata tree when Android is enabled
The system SHALL, when Android is enabled and a local `store/android/metadata/<package>/` tree exists, include its validation (via `gpc metadata validate`) in the same `zapp metadata plan` report as iOS's validation — a single `zapp metadata plan` run covers whichever platforms are enabled and present locally.

#### Scenario: Both platforms validated in one run
- **WHEN** `zapp metadata plan` runs for a project with both `store/ios/metadata/` and `store/android/metadata/<package>/` present
- **THEN** the report includes validation results for both platforms

#### Scenario: Android tree absent is not an error
- **WHEN** `zapp metadata plan` runs for a project with Android enabled but no `store/android/metadata/<package>/` directory yet
- **THEN** the report does not fail because of the Android platform — it simply has nothing to validate there

### Requirement: Android's apply path has no CHECK -> REUSE | CREATE branch
The system SHALL apply Android's local metadata tree as a single upsert operation (`gpc metadata push --confirm`) covering every locale present locally at once, without resolving a per-locale REUSE-vs-CREATE decision the way iOS's ASC path does — `gpc listings update`'s own upsert semantics make that branching unnecessary and would misrepresent how the underlying tool actually works.

#### Scenario: New and existing locales are both applied without distinction
- **WHEN** `zapp metadata apply --confirm` runs against an Android tree containing both a locale already listed on Play Console and one that is not
- **THEN** both are applied in the same push, with no separate "create" vs "update" reporting for either

### Requirement: Android apply without --confirm validates only
The system SHALL, when `zapp metadata apply` runs without `--confirm`, perform only Android's validation (identical to `zapp metadata plan`'s Android behavior) and MUST NOT call `gpc metadata push` under any circumstance without `--confirm`.

#### Scenario: Dry run never calls push
- **WHEN** `zapp metadata apply` is run without `--confirm` against a project with Android metadata present
- **THEN** no `gpc metadata push` call occurs, and the output states what validation found

### Requirement: Android content rating, Data Safety, ads declaration, app access, images, and release tracks are explicitly out of scope
The system SHALL NOT attempt to set Play Console's content rating, Data Safety section, ads declaration, or app-access instructions through this capability, since no corresponding `gpc` operation exists for any of them (verified against `gpc`'s full source) — this omission MUST be documented as a known, verified gap requiring manual Play Console steps, not left unstated. Screenshot/image content and release-track rollout are likewise out of scope for this capability, as deferred follow-up work rather than an unstated gap.

#### Scenario: No unsupported-declaration operation exists
- **WHEN** this capability's available operations are inspected
- **THEN** none of them set content rating, Data Safety, ads declaration, or app-access information, and Zapp's own documentation states these are manual steps
