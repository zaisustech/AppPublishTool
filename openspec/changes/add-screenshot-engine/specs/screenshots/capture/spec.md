## Purpose

Collects the raw, real app screenshots that every later planning/rendering step is required to use, so store screenshots are never based on invented UI.

## ADDED Requirements

### Requirement: Capture supports multiple raw-screenshot sources
The system SHALL provide a `screenshots capture` command that can source raw app screenshots from the iOS Simulator, the Android Emulator, an automated navigation/test script, or screenshots the developer has already provided.

#### Scenario: Developer supplies raw screenshots directly
- **WHEN** a developer places raw PNG screenshots in a designated raw-screenshots location instead of running a simulator/emulator capture
- **THEN** `screenshots capture` (or the planning step that follows it) recognizes and uses those provided files as valid raw screenshot sources

#### Scenario: Capturing from iOS Simulator
- **WHEN** `screenshots capture` is run with an iOS Simulator target available
- **THEN** it captures raw screenshots from the running simulator and stores them for use by the planning step

### Requirement: Automated navigation is optional, not required
The system SHALL NOT require automated in-app navigation to reach every screen. Rendering and the rest of the pipeline MUST function using developer-provided raw screenshots alone if automated navigation is not configured or not yet implemented for a given app.

#### Scenario: No navigation script configured
- **WHEN** a project has no automated navigation script configured for `screenshots capture`
- **THEN** the command does not fail the overall screenshot workflow; it falls back to using only the raw screenshots the developer has provided

### Requirement: Captured screenshots are real application output
The system SHALL only ever treat a captured screenshot as one actually produced by the running application (simulator, emulator, or developer-provided) — never a synthetically generated or mocked-up image standing in for a real screen.

#### Scenario: Missing raw screenshot for a planned feature
- **WHEN** no raw screenshot exists for a feature a plan wants to showcase
- **THEN** capture/planning reports the screenshot as missing rather than substituting a generated placeholder image as if it were real app output
