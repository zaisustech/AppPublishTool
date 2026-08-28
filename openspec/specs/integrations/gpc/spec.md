## Purpose

Provides read-only Google Play connectivity — tool availability, authentication status, and app-record lookup by package name — while making the Google Play Developer API's no-list/no-create constraint explicit rather than leaving it to be rediscovered later.

## ADDED Requirements

### Requirement: GPC tool availability is detected
The system SHALL detect whether the `gpc` CLI is installed and runnable, and SHALL report `unable_to_run` (never `fail`) when it is not, distinguishing "not installed" from an authentication or lookup failure.

#### Scenario: gpc CLI not installed
- **WHEN** a GPC check runs and the `gpc` binary is not found on `PATH`
- **THEN** the result status is `unable_to_run` with a detail naming the missing binary

### Requirement: GPC authentication status is checked read-only
The system SHALL determine whether a Google service-account credential usable by `gpc` is configured and valid, without creating, modifying, or deleting any GPC credential or resource.

#### Scenario: Valid service-account credential configured
- **WHEN** `gpc` is invoked with a configured service-account credential that Google accepts
- **THEN** the GPC check reports a pass status

#### Scenario: No or invalid service-account credential
- **WHEN** `gpc` is invoked without a configured credential, or Google rejects the configured credential
- **THEN** the GPC check reports a fail status distinguishing "no credential configured" from "credential rejected"

### Requirement: GPC app-record lookup is read-only and keyed by verified package name
The system SHALL look up an existing Google Play Console app record by the `android.package` value from `.publisher/app-facts.json` using only read operations, and SHALL NOT attempt to create a Play Console app record under any circumstance.

#### Scenario: Matching app record exists
- **WHEN** an app-record lookup is run with a `VERIFIED` `android.package` that matches an app already present in Play Console
- **THEN** the lookup reports the existing app record found, with the package name used as the source of identity

#### Scenario: No matching app record
- **WHEN** an app-record lookup is run with a `VERIFIED` `android.package` that does not match any app in Play Console
- **THEN** the lookup reports no existing record found and states that Play Console app creation is a manual, non-API step — it MUST NOT report this as a `CREATE`-able condition

#### Scenario: Package name not verified
- **WHEN** an app-record lookup is attempted while `android.package` has any status other than `VERIFIED`
- **THEN** the lookup is refused and reports that identity must be verified first, without calling GPC

### Requirement: No Play Console app enumeration is attempted
The system SHALL NOT attempt to list or enumerate all Play Console apps in an account, since the Google Play Developer API provides no such endpoint; every app lookup MUST be by an already-known package name.

#### Scenario: No enumeration code path exists
- **WHEN** the GPC adapter's public interface is inspected
- **THEN** it exposes no "list apps" or "enumerate apps" operation, only lookup-by-known-package-name via `findApp(packageName)`
