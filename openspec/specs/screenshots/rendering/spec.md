## Purpose

Deterministically turns a screenshot manifest into final store-ready PNGs using reusable HTML/CSS templates and device bezels, so the same manifest always produces the same pixels.

## ADDED Requirements

### Requirement: Render pipeline follows manifest -> template -> inject -> bezel -> PNG
The system SHALL provide a `screenshots render` command that, for each manifest entry: selects the named HTML/CSS template, injects the real screenshot image and generated copy into it, applies the device bezel defined by that template, renders the result via Playwright/Chromium, and produces a PNG file.

#### Scenario: Rendering a manifest entry
- **WHEN** `screenshots render` processes a manifest entry naming a registered template and a valid screenshot `source`
- **THEN** it produces a PNG file whose visible content reflects that template's bezel, that screenshot, and that entry's copy

### Requirement: Template pack exposes a stable injection contract
The system SHALL define a template-pack interface that every template (including the two initial templates ported from `app-store-dynamic-template1.html` and `app-store-dynamic-template2.html`) implements: a fixed rendering canvas size, a `setScreenshotData` entry point accepting at least `badge`, `title`, `description`, `screenshot`, and `statusTime`, and a designated DOM region that receives the injected screenshot and no other content.

#### Scenario: Adding a new template to the pack
- **WHEN** a new template is added to the template pack (e.g. a future `premium` or `kids-fun` style)
- **THEN** the renderer can drive it through the same `setScreenshotData` call used for the initial templates, without renderer code changes specific to that template

#### Scenario: Rendering with the ported initial templates
- **WHEN** `screenshots render` selects one of the two templates ported from the repository root HTML files
- **THEN** it produces the same visual output those files already produce when driven directly via `window.setScreenshotData` in a browser, confirming the port preserved behavior

### Requirement: Rendering is deterministic given the same manifest and inputs
The system SHALL produce the same PNG output (pixel-for-pixel, modulo font/OS rendering variance controlled for in the Playwright environment) when re-run with an unchanged manifest, unchanged source screenshots, and an unchanged template.

#### Scenario: Re-running render without changes
- **WHEN** `screenshots render` is run twice in a row with no changes to the manifest, source screenshots, or template
- **THEN** both runs produce equivalent PNG output for every manifest entry

### Requirement: Rendering never invents application UI
The system SHALL only place real captured screenshot pixels into a template's designated screenshot region. It SHALL NOT synthesize, mock, or otherwise fabricate application UI content in place of a real screenshot.

#### Scenario: Screenshot missing at render time
- **WHEN** a manifest entry's referenced screenshot file is missing at render time
- **THEN** rendering fails that entry with a clear error rather than rendering a fabricated placeholder UI as if it were real
