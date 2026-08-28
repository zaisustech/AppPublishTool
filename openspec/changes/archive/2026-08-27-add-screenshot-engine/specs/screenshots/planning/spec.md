## Purpose

Defines the AI-authored screenshot manifest that turns raw captured screens plus verified app facts into a store-compliant, renderable plan — without ever inventing UI or unsupported claims.

## ADDED Requirements

### Requirement: Plan command produces a structured manifest
The system SHALL provide a `screenshots plan` command that produces a manifest of the shape `{ template, screens: [{ source, feature, headline, subheadline }] }`, where `template` names a template-pack entry and each `screens` item references a real captured screenshot via `source`.

#### Scenario: Generating a manifest for a captured app
- **WHEN** `screenshots plan` is run after `screenshots capture` has produced raw screenshots
- **THEN** the resulting manifest references only existing captured screenshot files via `source`, with a `template` value that matches a registered template-pack entry

### Requirement: Manifest copy uses only real screens and verified facts
The system SHALL NOT allow a manifest to reference a screen that was not actually captured from the application, and SHALL NOT allow `headline`/`subheadline`/`feature` copy to claim a capability that is not backed by a verified or evidenced fact in `.publisher/app-facts.json`.

#### Scenario: Feature not evidenced in app facts
- **WHEN** an AI-authored plan attempts to headline a feature (e.g. "Offline mode") that has no corresponding capability evidence in `.publisher/app-facts.json`
- **THEN** plan generation rejects or flags that screen rather than emitting it as a validated manifest entry

#### Scenario: Referencing a non-existent screenshot
- **WHEN** a manifest entry's `source` does not correspond to any screenshot produced by `screenshots capture`
- **THEN** the plan command reports this as an error rather than producing a manifest that will fail at render time

### Requirement: Manifest copy is store-compliant
The system SHALL keep generated `headline`/`subheadline` copy consistent with store policy expectations (e.g. no unsupported superlative or legally-sensitive claims not backed by evidence), reusing the same evidence-based facts model used elsewhere in Zapp rather than free-form generation.

#### Scenario: Plan copy references only verified capabilities
- **WHEN** planning copy is generated for a screen tied to a capability fact marked `VERIFIED` or `INFERRED` with evidence
- **THEN** the generated copy is consistent with that fact's evidence and does not overstate it beyond what the evidence supports
