## MODIFIED Requirements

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

## ADDED Requirements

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
