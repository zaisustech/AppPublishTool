## Purpose

Gives users and agents a single, honest environment/readiness diagnostic before any publishing workflow runs, so failures are caught early and scores never mask a hard blocker.

## ADDED Requirements

### Requirement: Doctor checks the full environment/readiness surface
The system SHALL provide a `doctor` command that checks: project structure, Expo tooling, Node.js, Git, ASC availability/auth, GPC availability/auth, EAS availability/auth, general authentication state, iOS identity, Android identity, workflow state, and store readiness.

#### Scenario: Doctor run on a freshly cloned project
- **WHEN** `doctor` is run in a project that has never been discovered and has no stored credentials
- **THEN** it reports the status of every listed check category (project, Expo, Node, Git, ASC, GPC, EAS, auth, iOS identity, Android identity, workflow, store readiness), marking unavailable/unauthenticated checks clearly rather than omitting them

### Requirement: Doctor scores are informational and never override hard blockers
The system SHALL treat any score or aggregate readiness percentage produced by `doctor` as informational only. A hard blocker (e.g. a missing required identifier, failed authentication required for a requested action) SHALL always be surfaced and SHALL NOT be hidden or downgraded by a high overall score.

#### Scenario: High score with one hard blocker
- **WHEN** most doctor checks pass but iOS is enabled with no verified bundle identifier
- **THEN** doctor reports the missing bundle identifier as a blocking failure regardless of how high the aggregate score is, and does not report overall status as "ready"

### Requirement: Doctor output distinguishes checked-and-passed from unchecked
The system SHALL distinguish, for each category, between a check that ran and passed, a check that ran and failed, and a check that could not run (e.g. a required external tool is not installed), so results are never misreported as passing when they were simply skipped.

#### Scenario: EAS CLI not installed
- **WHEN** the EAS CLI is not available on the system running `doctor`
- **THEN** the EAS check is reported as unable-to-run (not silently passing and not counted as a generic failure indistinguishable from an auth failure)
