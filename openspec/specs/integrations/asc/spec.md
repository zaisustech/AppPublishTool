## Purpose

Provides read-only App Store Connect connectivity — tool availability, authentication status, app-record lookup by bundle identifier, and bundle-ID lookup/creation — that later iOS workflow changes build mutating operations on top of.

## Requirements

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

### Requirement: ASC bundle-ID lookup is read-only and keyed by verified bundle identifier
The system SHALL look up whether an ASC bundle ID already exists for the `ios.bundleIdentifier` value from `.publisher/app-facts.json`, using only read operations, and SHALL NOT register a bundle ID as part of this lookup.

#### Scenario: Matching bundle ID exists
- **WHEN** a bundle-ID lookup is run with a `VERIFIED` `ios.bundleIdentifier` that matches a bundle ID already registered in ASC
- **THEN** the lookup reports the existing bundle ID found, with the identifier used as the source of identity

#### Scenario: No matching bundle ID
- **WHEN** a bundle-ID lookup is run with a `VERIFIED` `ios.bundleIdentifier` that does not match any registered bundle ID
- **THEN** the lookup reports no existing bundle ID found, without registering one

#### Scenario: Bundle identifier not verified
- **WHEN** a bundle-ID lookup is attempted while `ios.bundleIdentifier` has any status other than `VERIFIED`
- **THEN** the lookup is refused and reports that identity must be verified first, without calling ASC

### Requirement: ASC bundle-ID creation is a mutating operation, gated behind explicit confirmation
The system SHALL provide a bundle-ID creation operation that registers a new ASC bundle ID for a verified, not-yet-registered identifier. Unlike every other requirement in this capability, this operation performs a real, irreversible-by-Zapp mutation against App Store Connect — it MUST NOT be reachable from any read-only command (`zapp doctor`, `zapp plan`), only from the `apply` capability's `--confirm`-gated execution path.

#### Scenario: Successful bundle-ID creation
- **WHEN** bundle-ID creation is invoked for a `VERIFIED` `ios.bundleIdentifier` with no existing matching bundle ID, from the `apply` capability's confirmed execution path
- **THEN** ASC registers a new bundle ID for that identifier, and the operation reports success naming the created identifier

#### Scenario: Creation refused for an already-registered identifier
- **WHEN** bundle-ID creation is invoked for an identifier that already has a matching ASC bundle ID
- **THEN** the operation refuses to create a duplicate and reports the existing bundle ID instead, without calling ASC's create endpoint

#### Scenario: Creation is unreachable from read-only commands
- **WHEN** `zapp doctor` or `zapp plan` runs
- **THEN** neither command calls the bundle-ID creation operation under any circumstance
