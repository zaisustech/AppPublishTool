## Purpose

Defines the resource lifecycle model every store-mutating workflow (iOS, Android, and future platforms) must use before creating or changing anything remotely, so Zapp never creates a duplicate resource or mutates state blindly.

## ADDED Requirements

### Requirement: Every mutating resource follows CHECK -> REUSE | CREATE | UPDATE | BLOCK
The system SHALL model every store resource that a workflow might create or modify using the lifecycle: resolve configured identity, validate it, query the remote store, then either reuse an existing matching resource, create the exact configured resource if none exists, update it if a change is needed and permitted, or block if validation/identity fails.

#### Scenario: Resource already exists remotely
- **WHEN** a workflow checks a store resource whose identity matches an existing remote resource
- **THEN** the model records the proposed action as `REUSE` and does not attempt to create a duplicate

#### Scenario: No matching resource exists
- **WHEN** a workflow checks a store resource and the remote store has no resource matching the resolved identity
- **THEN** the model records the proposed action as `CREATE`, using only the exact configured identity — never a derived or guessed one

#### Scenario: Identity cannot be validated
- **WHEN** the resolved identity for a resource fails validation (e.g. missing or malformed bundle identifier)
- **THEN** the model records the proposed action as `BLOCK` and does not proceed to a remote query

### Requirement: Model exposes current state, desired state, action, and identity source
For every resource represented in the model, the system SHALL expose its current (remote-observed) state, its desired (locally configured) state, the proposed action (`REUSE`/`CREATE`/`UPDATE`/`BLOCK`), and the source of the identity used to resolve it (e.g. "resolved-expo-config").

#### Scenario: Inspecting a proposed action before mutation
- **WHEN** a user or agent inspects a resource's entry in the model prior to any mutating call
- **THEN** they can see its current state, desired state, proposed action, and identity source without the system having made any remote mutating call yet

### Requirement: This change models resources without performing remote mutations
This change SHALL populate the store-resource model using only locally available evidence (from project discovery and capability detection). It SHALL NOT perform any remote store API calls; remote CHECK queries and CREATE/UPDATE mutations are implemented by the platform-specific (iOS/Android) workflows that consume this model.

#### Scenario: Running discovery alone produces no remote calls
- **WHEN** `zapp discover` runs without any iOS/Android publishing workflow invoked
- **THEN** no App Store Connect, Google Play, or EAS API calls are made, and the store-resource model entries it produces are based solely on local project facts
