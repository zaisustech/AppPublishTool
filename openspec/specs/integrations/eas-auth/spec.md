## Purpose

Extends Zapp's existing EAS tool-availability check with a read-only authentication status check, so `doctor` and `zapp plan` can distinguish "EAS CLI not installed" from "EAS CLI installed but not logged in."

## ADDED Requirements

### Requirement: EAS authentication status is checked read-only
The system SHALL determine whether the `eas` CLI has an active authenticated session, without creating, modifying, or deleting any EAS credential, project, or build.

#### Scenario: eas is authenticated
- **WHEN** the `eas` CLI reports an active logged-in account
- **THEN** the EAS authentication check reports a pass status naming the active account

#### Scenario: eas is not authenticated
- **WHEN** the `eas` CLI reports no active logged-in account
- **THEN** the EAS authentication check reports a fail status, distinct from the existing "EAS CLI not installed" result

#### Scenario: eas CLI not installed
- **WHEN** the `eas` binary is not found on `PATH`
- **THEN** the authentication check is not attempted and the existing tool-availability result (`unable_to_run`) is reported instead
