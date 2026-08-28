## ADDED Requirements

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
