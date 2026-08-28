## Purpose

Gives Zapp a single place to configure the credentials `asc`, `gpc`, and `eas` need, so a user sets up auth once through Zapp instead of learning three separate credential flows, while meeting the PRD's secret-handling rules.

## ADDED Requirements

### Requirement: Zapp stores platform credentials without committing or printing them
The system SHALL provide `zapp auth ios` and `zapp auth android` commands that capture the credential material each specialist CLI needs (an ASC API key for iOS, a Google service-account key for Android) and persist it outside the project's Git-tracked files.

#### Scenario: Credential file is git-ignored
- **WHEN** `zapp auth ios` or `zapp auth android` persists credential material to disk
- **THEN** the storage location is covered by `.gitignore` (or stored outside the project directory entirely) and `git status` never shows it as trackable

#### Scenario: Credential material is never printed
- **WHEN** `zapp auth ios`, `zapp auth android`, `zapp doctor`, or `zapp plan` runs
- **THEN** no command output, log line, or error message contains the raw private key, API key, or service-account key contents

### Requirement: Stored credentials are usable by the ASC/GPC/EAS adapters without re-entry
The system SHALL make a credential captured via `zapp auth ios` / `zapp auth android` available to the corresponding adapter (ASC, GPC) for subsequent commands in the same project, without requiring the user to re-supply it each time.

#### Scenario: Subsequent command reuses stored credential
- **WHEN** `zapp doctor` or `zapp plan` runs after `zapp auth ios` has successfully stored an ASC credential
- **THEN** the ASC check uses the stored credential automatically, without prompting for it again

### Requirement: Credential capture fails closed on an invalid credential
The system SHALL verify a newly supplied credential against the corresponding read-only check (ASC auth check, GPC auth check) before reporting `zapp auth ios` / `zapp auth android` as successful, and SHALL NOT persist a credential that fails that check without the user explicitly confirming it anyway.

#### Scenario: Invalid credential supplied
- **WHEN** `zapp auth ios` is given an API key that ASC rejects
- **THEN** the command reports the failure and does not silently store the rejected credential as if it were valid
