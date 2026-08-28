## Purpose

Gives Zapp `zapp build`, `zapp submit`, and `zapp status` — the CLI commands that trigger and track a real iOS or Android build/submission, following the same dry-run/`--confirm` mutation-safety convention as `zapp apply`, adapted for operations that run asynchronously in the cloud rather than completing instantly.

## Requirements

### Requirement: Build and submit are dry runs without --confirm
The system SHALL treat `zapp build` and `zapp submit` run without `--confirm` as dry runs: each reports what would happen (platform, profile, current EAS auth status) without calling any mutating EAS operation. This applies identically regardless of which `--platform` value (`ios`, the default, or `android`) is in effect.

#### Scenario: Build dry run performs no mutation
- **WHEN** `zapp build` is run without `--confirm`
- **THEN** no EAS build is started, and the output states what would be built (including the resolved platform) if `--confirm` were passed

#### Scenario: Submit dry run performs no mutation
- **WHEN** `zapp submit` is run without `--confirm`
- **THEN** no EAS submission is started, and the output states what would be submitted (including the resolved platform) if `--confirm` were passed

### Requirement: Build and submit require EAS authentication before mutating
The system SHALL check EAS authentication status before starting a build or submission when `--confirm` is passed, and SHALL BLOCK with a clear message — without attempting the operation — when not authenticated. EAS authentication is a single account-level login, not platform-specific, so this check is identical regardless of `--platform`.

#### Scenario: Confirmed build blocked when not authenticated
- **WHEN** `zapp build --confirm` is run (for either platform) while `eas whoami` reports no authenticated session
- **THEN** the command reports that EAS authentication is required and does not call `eas build`

#### Scenario: Confirmed submit blocked when not authenticated
- **WHEN** `zapp submit --confirm` is run (for either platform) while `eas whoami` reports no authenticated session
- **THEN** the command reports that EAS authentication is required and does not call `eas submit`

### Requirement: Confirmed build and submit never wait for completion
The system SHALL, when `--confirm` is passed, start the build or submission and return as soon as EAS accepts the request — it MUST NOT block until the cloud job finishes, regardless of how long that takes or which platform was targeted.

#### Scenario: Confirmed build returns immediately
- **WHEN** `zapp build --confirm` is run against an authenticated, valid profile, for either platform
- **THEN** the command returns with the new build's ID without waiting for the build to complete

#### Scenario: Confirmed submit returns immediately
- **WHEN** `zapp submit --confirm` is run against a completed build, for either platform
- **THEN** the command returns with the new submission's ID without waiting for the submission to complete

### Requirement: The most recent build and submission are persisted per platform for later commands to find
The system SHALL provide a `--platform <ios|android>` flag on `zapp build`, `zapp submit`, and `zapp status`, defaulting to `ios` for backward compatibility. The system SHALL record the most recently started build's ID and the most recently started submission's ID **for the platform that was targeted** in `.publisher/eas-state.json` (under that platform's own section) whenever a confirmed `zapp build`/`zapp submit` succeeds, so `zapp submit` and `zapp status` can find them without the user re-supplying an ID — and so that an in-flight build/submission on one platform has no effect on what the other platform's commands report by default.

#### Scenario: Submit defaults to the last recorded build for the same platform
- **WHEN** `zapp submit --platform android --confirm` is run without `--build-id`, after a prior `zapp build --platform android --confirm` recorded an Android build ID
- **THEN** the submission targets that recorded Android build ID, not any recorded iOS build ID

#### Scenario: Status defaults to the last recorded build and submission for the requested platform
- **WHEN** `zapp status --platform android` is run with no `--build-id`/`--submission-id` flags, after prior confirmed Android `zapp build`/`zapp submit` runs recorded IDs
- **THEN** the reported status covers those recorded Android IDs

#### Scenario: Platforms' recorded state is independent
- **WHEN** `zapp build --platform ios --confirm` has recorded an iOS build ID and `zapp build --platform android --confirm` has separately recorded an Android build ID
- **THEN** `zapp status --platform ios` (default) reports only the iOS build, and `zapp status --platform android` reports only the Android build

#### Scenario: No recorded state and no ID supplied
- **WHEN** `zapp submit` or `zapp status` is run for a given platform with no ID flag and no prior recorded build/submission exists for that platform
- **THEN** the command reports that no build/submission is known for that platform, rather than guessing, falling back to the other platform's state, or failing with an unrelated error

### Requirement: Status reporting is read-only
The system SHALL provide `zapp status` as a read-only command that never starts a build or submission, regardless of its arguments or which `--platform` value is in effect.

#### Scenario: Status never mutates
- **WHEN** `zapp status` is run with any combination of `--platform`/`--build-id`/`--submission-id` flags
- **THEN** no EAS build or submission is started as a result
