## Purpose

Resolves verifiable, evidence-backed facts about an existing Expo/React Native project — identity, platform enablement, and understanding — so no later Zapp workflow ever has to guess.

## ADDED Requirements

### Requirement: Discover command inspects all canonical project sources
The system SHALL provide a `discover` command that inspects, at minimum: `package.json`, `app.json`, `app.config.*`, the resolved Expo configuration, `eas.json`, iOS and Android native folders when present, application source code, lock files, PRD/README files when present, and Git history.

#### Scenario: Discover runs against a standard Expo project
- **WHEN** `discover` is run inside a project containing `package.json`, `app.json`, and an `ios/`/`android/` folder
- **THEN** the command reads all of the listed sources and produces canonical app facts, evidence records, detected platforms, detected capabilities, conflicts, and blockers without erroring on any source that is simply absent

### Requirement: Effective Expo configuration is resolved, not read directly
The system SHALL resolve the effective Expo configuration by invoking `npx expo config --type public --json` rather than reading `app.json` alone, because the project may define configuration in `app.config.js` or `app.config.ts`.

#### Scenario: Project uses app.config.ts
- **WHEN** a project defines its Expo configuration in `app.config.ts` instead of `app.json`
- **THEN** discovery resolves the effective configuration via the Expo CLI and extracts `ios.bundleIdentifier` / `android.package` from the resolved output, not from a static read of `app.json`

### Requirement: Bundle and package identifiers are never derived from the app name
The system SHALL NOT derive `ios.bundleIdentifier` or `android.package` from the application's display name or any other heuristic. These values MUST come only from the resolved Expo configuration or equivalent verified project configuration.

#### Scenario: App name looks like a domain but no identifier is configured
- **WHEN** the app is named "com.example.app" but no `ios.bundleIdentifier` is set in the resolved Expo config and iOS is an enabled platform
- **THEN** discovery marks the iOS bundle identifier fact as `NEEDS_USER_INPUT` (or `UNKNOWN`) and records a blocker rather than inferring `com.example.app` from the app name

### Requirement: Missing identifier for an enabled platform blocks
The system SHALL report a blocker when an enabled platform (iOS or Android) lacks its required identifier (`bundleIdentifier` or `package` respectively) after discovery.

#### Scenario: iOS enabled with no bundle identifier configured
- **WHEN** iOS is an enabled platform in the resolved Expo config and no `ios.bundleIdentifier` value is present
- **THEN** the discovery output includes a blocker naming the missing iOS bundle identifier, and any downstream identity-dependent workflow MUST treat this as blocking rather than proceeding

### Requirement: Canonical app facts are persisted with a fact-state model
The system SHALL write discovery output to `.publisher/app-facts.json` containing at least: `schemaVersion`, `project` (type, name), per-platform `platforms.ios.bundleIdentifier` / `platforms.android.packageName` (each an object with `value`, `status`, `evidence`), `capabilities`, `privacy`, and `analysis.understandingScore`. Every fact's `status` SHALL be one of `VERIFIED`, `INFERRED`, `UNKNOWN`, `CONFLICTED`, or `NEEDS_USER_INPUT`.

#### Scenario: Verified identifier is written with evidence
- **WHEN** discovery resolves `ios.bundleIdentifier` from the resolved Expo config
- **THEN** `.publisher/app-facts.json` records that value with `status: "VERIFIED"` and `evidence` including `"resolved-expo-config"`

#### Scenario: Unknown is preferred over a guess
- **WHEN** discovery cannot determine a fact from any verified source
- **THEN** the fact is written with `status: "UNKNOWN"` rather than populated with an inferred or guessed value presented as verified

### Requirement: Source-of-truth precedence governs conflicting evidence
When evidence from multiple sources conflicts, the system SHALL prefer, in order: resolved Expo configuration; actual application source code; package/dependency manifests; native configuration; EAS configuration; Git history; PRD; README; other documentation; user assumptions. Documentation SHALL NOT override contradictory source evidence without explicit user confirmation.

#### Scenario: README claims a feature contradicted by source code
- **WHEN** a project's README describes a capability (e.g. "no analytics") that source code evidence contradicts (an analytics SDK is imported and configured)
- **THEN** discovery marks the corresponding fact as `CONFLICTED` and records both pieces of evidence rather than silently trusting the README

### Requirement: Evidence records accompany every derived fact
The system SHALL record, for each derived or conflicting fact, the evidence supporting it (e.g. which file or command produced it), so an agent or human can audit why a fact has its given value and status.

#### Scenario: Auditing a capability fact
- **WHEN** a user inspects `.publisher/app-facts.json` for a detected capability
- **THEN** the corresponding evidence entries identify which dependency, import, or configuration file produced that capability detection
