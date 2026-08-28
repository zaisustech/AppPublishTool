## Purpose

Gives Zapp its first command that actually performs a mutation, executing `store-resource-planning`'s `CREATE` decisions only when explicitly confirmed, per the PRD's `discover → plan → explicit apply` safety rule.

## ADDED Requirements

### Requirement: Apply re-evaluates the same CHECK model as plan
The system SHALL provide a `zapp apply` command that evaluates the exact same per-platform `CHECK → REUSE | CREATE | UPDATE | BLOCK` decisions `zapp plan` reports, by reusing that evaluation rather than re-implementing it, so the two commands can never disagree about what state a resource is in.

#### Scenario: Apply and plan report identical decisions for the same project state
- **WHEN** `zapp plan` and `zapp apply` (without `--confirm`) are run back to back against an unchanged project
- **THEN** both report the same decision for every platform and resource

### Requirement: Apply without --confirm performs no mutation
The system SHALL treat `zapp apply` run without `--confirm` as a dry run: it reports every decision exactly as `zapp plan` would, and performs zero mutating operations.

#### Scenario: Apply without --confirm is a no-op
- **WHEN** `zapp apply` is run without `--confirm` against a project with a `CREATE`-able bundle-ID decision
- **THEN** no ASC bundle ID is created, and the command's output states what would be created if `--confirm` were passed

### Requirement: Apply with --confirm executes CREATE decisions it supports
The system SHALL, when run with `--confirm`, execute the creation operation for each decision that resolved to `CREATE` and that this change's scope supports automating (bundle-ID creation only — app-record creation remains `BLOCK`-only and is never executed by `apply`).

#### Scenario: Confirmed apply creates a missing bundle ID
- **WHEN** `zapp apply --confirm` is run against a project whose iOS bundle-ID decision is `CREATE`
- **THEN** Zapp registers the ASC bundle ID and reports the created resource

#### Scenario: Confirmed apply never attempts an unsupported creation
- **WHEN** `zapp apply --confirm` is run against a project whose iOS app-record decision is `BLOCK`
- **THEN** Zapp does not attempt to create the app record and reports the same manual-step message `zapp plan` would

#### Scenario: REUSE and BLOCK decisions are never acted on
- **WHEN** `zapp apply --confirm` is run against a project where every decision is `REUSE` or `BLOCK`
- **THEN** no mutating operation is performed for any platform

### Requirement: Apply reports what it did, distinctly from what it only planned
The system SHALL make it unambiguous, in `zapp apply`'s output, which decisions were actually executed (mutation performed) versus which were only reported (as with `zapp plan`), so a user reading the output cannot mistake a dry run for a completed action or vice versa.

#### Scenario: Output distinguishes executed from reported decisions
- **WHEN** `zapp apply --confirm` runs with a mix of `REUSE`, `BLOCK`, and `CREATE` decisions across platforms
- **THEN** the output clearly marks the `CREATE` decision that was actually executed differently from the `REUSE`/`BLOCK` decisions that were only reported
