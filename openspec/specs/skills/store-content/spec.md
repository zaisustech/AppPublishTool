# skills/store-content Specification

## Purpose

Defines the conformance requirements a Store Content Skill's guidance must satisfy: generated title/subtitle/description/keywords/release-notes/screenshot-copy content must be grounded in real evidence and must actually fit the real local file schemas `zapp metadata plan`/`zapp screenshots plan` will validate — not generic marketing advice disconnected from what Zapp actually checks.

## Requirements

### Requirement: Generated content is grounded in evidenced facts, never an unevidenced claim
The skill SHALL direct the AI to write store-listing copy only from capabilities and facts that appear in `.publisher/app-facts.json` with real evidence, applying the identical discipline `skills/store-screenshots/SKILL.md` already requires for screenshot headlines (rule 2: every claimed feature must be evidenced) to title/subtitle/description/keywords/release-notes copy as well.

#### Scenario: Copy claims an evidenced capability
- **WHEN** generated description text references a capability
- **THEN** that capability appears in `.publisher/app-facts.json`'s `capabilities` array with `installed`, `imported`, `configured`, or `used` evidence

#### Scenario: Copy does not claim an unevidenced capability
- **WHEN** the AI is asked to write copy mentioning a feature with no corresponding evidenced capability
- **THEN** the skill's guidance directs it to omit or flag that claim rather than writing it anyway

### Requirement: Generated content fits each platform's real local file schema
The skill SHALL direct the AI to write iOS content into `store/ios/metadata/<locale>/{app-info.json,version-info.json}` matching `schemas/app-info.schema.json`/`schemas/version-info.schema.json` exactly, and Android content into `store/android/metadata/<package>/listings/<locale>/{title.txt,short_description.txt,full_description.txt,video.txt}` as gpc's real per-field plain-text files — never a Zapp-invented format for either platform.

#### Scenario: iOS content matches the real schema fields
- **WHEN** the AI writes iOS store content
- **THEN** it populates exactly the fields `schemas/app-info.schema.json`/`schemas/version-info.schema.json` define (name, subtitle, privacyPolicyUrl, whatsNew, description, keywords, marketingUrl, supportUrl, promotionalText) and no others

#### Scenario: Android content matches gpc's real file layout
- **WHEN** the AI writes Android store content
- **THEN** it writes one plain-text file per field (`title.txt`, `short_description.txt`, `full_description.txt`, `video.txt`) under the correct `<package>/listings/<locale>/` path, not a JSON structure

### Requirement: Screenshot copy defers to the existing screenshot skill, not a duplicate ruleset
The skill SHALL direct the AI to `skills/store-screenshots/SKILL.md` for screenshot headline/subheadline/badge copy specifically, rather than restating those rules independently — avoiding two skills defining potentially-diverging rules for the same output.

#### Scenario: Screenshot copy guidance points to the existing skill
- **WHEN** the AI is generating screenshot copy as part of store content work
- **THEN** the skill's guidance directs it to follow `skills/store-screenshots/SKILL.md`'s rules rather than restating a separate set

### Requirement: Content respects each platform's real length/structure constraints
The skill SHALL direct the AI to respect the real constraints each platform enforces on the fields it's writing (e.g. iOS app name/subtitle length limits confirmed from `asc`'s real documentation during `add-ios-metadata-locales`) rather than leaving that validation entirely to `zapp metadata plan` to discover after the fact.

#### Scenario: Generated content anticipates known real limits
- **WHEN** the AI writes a field with a known real length constraint
- **THEN** the skill's guidance directs it to write within that constraint rather than relying solely on `zapp metadata plan` to catch an oversized value
