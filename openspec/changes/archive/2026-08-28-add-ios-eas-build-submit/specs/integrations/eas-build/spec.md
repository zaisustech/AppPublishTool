## Purpose

Provides the adapter-level operations for triggering and checking on real EAS builds and submissions — a fundamentally different shape from the rest of Zapp's integrations, since a build is a long-running cloud job rather than an instant resource lookup or creation.

## ADDED Requirements

### Requirement: Build status lookup is read-only and keyed by build ID
The system SHALL look up the current status of a previously started EAS build by its build ID, using only a read operation, and SHALL NOT start a new build as part of this lookup.

#### Scenario: Build found
- **WHEN** a build-status lookup is run with a build ID that EAS recognizes
- **THEN** the lookup reports the build's current status (e.g. in-progress, finished, errored)

#### Scenario: Build ID not recognized
- **WHEN** a build-status lookup is run with a build ID EAS does not recognize
- **THEN** the lookup reports a clear "not found" result rather than a generic failure

### Requirement: Starting a build is a mutating operation that returns immediately
The system SHALL provide an operation that starts a new EAS build for a given profile and platform without waiting for the build to complete, returning the new build's ID as soon as EAS accepts the request.

#### Scenario: Build accepted
- **WHEN** a build is started for a valid profile
- **THEN** the operation returns the new build's ID without blocking until the build finishes

#### Scenario: Build rejected (e.g. missing eas.json profile)
- **WHEN** a build is started for a profile that does not exist in the project's `eas.json`
- **THEN** the operation reports the real failure EAS returned, without inventing a different explanation or attempting to fix the configuration itself

### Requirement: Submission status lookup is read-only and keyed by submission ID
The system SHALL look up the current status of a previously started EAS submission by its submission ID, using only a read operation, and SHALL NOT start a new submission as part of this lookup.

#### Scenario: Submission found
- **WHEN** a submission-status lookup is run with a submission ID that EAS recognizes
- **THEN** the lookup reports the submission's current status

#### Scenario: Submission ID not recognized
- **WHEN** a submission-status lookup is run with a submission ID EAS does not recognize
- **THEN** the lookup reports a clear "not found" result rather than a generic failure

### Requirement: Submitting a build is a mutating operation that returns immediately
The system SHALL provide an operation that submits an already-completed EAS build (identified by build ID) to the App Store without waiting for the submission to complete, returning the new submission's ID as soon as EAS accepts the request.

#### Scenario: Submission accepted
- **WHEN** a submission is started for a build ID that has a completed EAS build
- **THEN** the operation returns the new submission's ID without blocking until the submission finishes

#### Scenario: Submission rejected (e.g. build not yet finished)
- **WHEN** a submission is attempted for a build ID whose build has not finished successfully
- **THEN** the operation reports the real failure EAS returned, without inventing a different explanation
