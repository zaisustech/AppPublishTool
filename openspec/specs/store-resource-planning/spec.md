## Purpose

Implements FR-3's `CHECK → REUSE | CREATE | UPDATE | BLOCK` resource model as a read-only dry-run report (`zapp plan`), so a user or AI agent can see what a future publish would do before anything mutates.

## Requirements

### Requirement: Plan command reports a resource decision per enabled platform
The system SHALL provide a `zapp plan` command that, for each platform enabled in `.publisher/app-facts.json`, reports a `CHECK → REUSE | CREATE | UPDATE | BLOCK` decision, the current state, the desired state, and the source of identity used — without performing any mutating operation.

#### Scenario: iOS app record already exists
- **WHEN** `zapp plan` runs with a `VERIFIED` `ios.bundleIdentifier` that matches an existing ASC app record
- **THEN** the iOS decision is reported as `REUSE`, naming the existing record and the bundle identifier as the source of identity

#### Scenario: iOS app record does not exist
- **WHEN** `zapp plan` runs with a `VERIFIED` `ios.bundleIdentifier` that matches no existing ASC app record
- **THEN** the iOS decision is reported as `BLOCK`, naming the required manual App Store Connect step, since creating a new app record is only possible via Apple's private iris/cookie-session API, which Zapp does not automate

#### Scenario: Android app record already exists
- **WHEN** `zapp plan` runs with a `VERIFIED` `android.package` that matches an existing Play Console app
- **THEN** the Android decision is reported as `REUSE`, naming the package name as the source of identity

#### Scenario: Android app record does not exist
- **WHEN** `zapp plan` runs with a `VERIFIED` `android.package` that matches no existing Play Console app
- **THEN** the Android decision is reported as `BLOCK`, naming the required manual Play Console app-creation step, since Android app creation cannot be automated via the API

#### Scenario: Required identity missing or unverified
- **WHEN** `zapp plan` runs for a platform whose required identifier is missing or not `VERIFIED`
- **THEN** that platform's decision is reported as `BLOCK`, naming the missing or unverified fact, without querying ASC or GPC for that platform

### Requirement: Plan command never mutates a remote resource
The system SHALL NOT call any ASC or GPC operation from `zapp plan` other than a read-only lookup; `zapp plan` MUST have no capability to create, update, or delete a remote resource.

#### Scenario: Repeated plan runs produce no side effects
- **WHEN** `zapp plan` is run multiple times in a row against an unchanged project
- **THEN** each run reports the same decisions and no new remote resource is created between runs

### Requirement: Plan output surfaces credential/auth prerequisites
The system SHALL report when a platform's plan decision could not be fully evaluated because ASC, GPC, or EAS authentication is missing or invalid, distinguishing that condition from an identity-verification block.

#### Scenario: ASC not authenticated
- **WHEN** `zapp plan` runs for iOS while the ASC authentication check fails
- **THEN** the iOS decision reports that authentication is required before a `REUSE`/`CREATE` decision can be determined, rather than silently reporting `CREATE`

### Requirement: Plan command reports a separate bundle-ID decision for iOS
The system SHALL report, alongside the iOS app-record decision, an independent `CHECK → REUSE | CREATE` decision for the ASC bundle-ID resource identified by `ios.bundleIdentifier`, since bundle-ID creation (unlike app-record creation) is automatable via the standard ASC API-key auth.

#### Scenario: Bundle ID already registered
- **WHEN** `zapp plan` runs with a `VERIFIED` `ios.bundleIdentifier` that matches an existing ASC bundle ID
- **THEN** the bundle-ID decision is reported as `REUSE`, separately from the app-record decision

#### Scenario: Bundle ID not yet registered
- **WHEN** `zapp plan` runs with a `VERIFIED` `ios.bundleIdentifier` that matches no existing ASC bundle ID
- **THEN** the bundle-ID decision is reported as `CREATE`, describing what would be registered, without registering it

#### Scenario: Bundle-ID decision and app-record decision can differ
- **WHEN** `zapp plan` runs for an identifier that is already registered as a bundle ID but has no corresponding ASC app record yet
- **THEN** the bundle-ID decision reports `REUSE` while the app-record decision reports `BLOCK`, shown as two distinct outcomes for the same platform
