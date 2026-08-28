## Purpose

Deterministically detects which app capabilities (push, IAP, auth providers, sensors, analytics, etc.) a project actually has evidence for, distinguishing mere dependency presence from real usage, so store questionnaires and metadata are never based on assumption.

## ADDED Requirements

### Requirement: Scanner detects evidence for the required capability set
The system SHALL detect evidence for, at minimum: push notifications, in-app purchases, RevenueCat, React Native IAP, Apple authentication, Google authentication, location, camera, microphone, image picker, media library, analytics, crash reporting, advertising, account/login, and backend/network usage.

#### Scenario: Project uses RevenueCat and camera access
- **WHEN** a project depends on `react-native-purchases` and requests camera permission in its native configuration
- **THEN** the capability scan reports evidence for both `RevenueCat` (in-app purchases) and `camera`

### Requirement: Detection distinguishes installed, imported, configured, and used
For each capability, the system SHALL distinguish at least four levels of evidence: the dependency is installed; the dependency is imported somewhere in source; the dependency/permission is configured (e.g. native permission entry, plugin config); and the capability is actually invoked/used in application code.

#### Scenario: Dependency installed but never imported
- **WHEN** a package that provides a capability (e.g. a location library) is listed in `package.json` but never imported anywhere in source
- **THEN** the capability record for that dependency reports `installed: true` and `imported: false`, rather than being marked as a fully used capability

#### Scenario: Capability fully wired
- **WHEN** a package is installed, imported, has a corresponding native permission/config entry, and is called from application code
- **THEN** the capability record reports all four evidence levels as true

### Requirement: Capability facts feed the canonical app-facts model
The system SHALL write detected capabilities into the `capabilities` section of `.publisher/app-facts.json` using the same evidence-and-status conventions as other discovered facts.

#### Scenario: Capability detection populates app-facts.json
- **WHEN** discovery completes a capability scan
- **THEN** `.publisher/app-facts.json`'s `capabilities` section contains one entry per detected capability with its evidence levels, consistent with the project-discovery fact-state model
