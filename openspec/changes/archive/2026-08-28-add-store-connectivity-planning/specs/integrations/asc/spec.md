## Purpose

Provides read-only App Store Connect connectivity — tool availability, authentication status, and app-record lookup by bundle identifier — that later iOS workflow changes can build mutating operations on top of.

## ADDED Requirements

### Requirement: ASC tool availability is detected without assuming a platform
The system SHALL detect whether the `asc` CLI is installed and runnable, and SHALL report `unable_to_run` (never `fail`) when the host operating system cannot run it at all, since `asc` requires macOS.

#### Scenario: asc CLI unavailable on a non-macOS host
- **WHEN** an ASC check runs on a host that is not macOS
- **THEN** the result status is `unable_to_run` with a detail explaining `asc` requires macOS, and no attempt is made to execute the `asc` binary

#### Scenario: asc CLI not installed on macOS
- **WHEN** an ASC check runs on macOS and the `asc` binary is not found on `PATH`
- **THEN** the result status is `unable_to_run` with a detail naming the missing binary, distinct from an authentication failure

### Requirement: ASC authentication status is checked read-only
The system SHALL determine whether `asc` has a valid authenticated session without creating, modifying, or deleting any ASC credential or resource.

#### Scenario: asc is authenticated
- **WHEN** `asc` reports an active authenticated account
- **THEN** the ASC check reports a pass status naming the active account

#### Scenario: asc is not authenticated
- **WHEN** `asc` reports no active authenticated account
- **THEN** the ASC check reports a fail status distinguishing "not authenticated" from "tool not installed"

### Requirement: ASC app-record lookup is read-only and keyed by verified bundle identifier
The system SHALL look up an existing App Store Connect app record by the `ios.bundleIdentifier` value from `.publisher/app-facts.json`, using only read operations, and SHALL NOT create an app record as part of this lookup.

#### Scenario: Matching app record exists
- **WHEN** an app-record lookup is run with a `VERIFIED` `ios.bundleIdentifier` that matches an app already listed in ASC
- **THEN** the lookup reports the existing app record found, with the identifier used as the source of identity

#### Scenario: No matching app record
- **WHEN** an app-record lookup is run with a `VERIFIED` `ios.bundleIdentifier` that does not match any app listed in ASC
- **THEN** the lookup reports no existing record found, without creating one

#### Scenario: Bundle identifier not verified
- **WHEN** an app-record lookup is attempted while `ios.bundleIdentifier` has any status other than `VERIFIED`
- **THEN** the lookup is refused and reports that identity must be verified first, without calling ASC
