## 1. Template pack setup

- [x] 1.1 Create `src/screenshots/templates/bold-hero/template.html` and `src/screenshots/templates/clean-minimal/template.html` by relocating `app-store-dynamic-template1.html` and `app-store-dynamic-template2.html` respectively, and verify each renders identically to its original file when opened directly and driven via `window.setScreenshotData`
- [x] 1.2 Delete the original root-level `app-store-dynamic-template1.html` / `app-store-dynamic-template2.html` once ported, and verify no remaining reference to the old paths exists in the repo
- [x] 1.3 Document the template-pack interface (canvas size, `setScreenshotData` field contract, required DOM hooks) in a README under `src/screenshots/templates/`, and verify it accurately describes both ported templates' actual behavior

## 2. Screenshot manifest schema

- [x] 2.1 Add `schemas/screenshot-manifest.schema.json` for the `{ template, screens: [{ source, feature, headline, subheadline }] }` shape, and verify a fixture manifest for each ported template validates against it
- [x] 2.2 Add manifest validation that rejects a `source` not present among captured screenshots, and verify a fixture with a dangling `source` reference is rejected before render

## 3. `screenshots capture`

- [x] 3.1 Implement raw screenshot capture from iOS Simulator when available, and verify it writes files to a designated raw-screenshots directory
- [x] 3.2 Implement raw screenshot capture from Android Emulator when available, and verify it writes files to the same raw-screenshots directory convention
- [x] 3.3 Implement recognition of developer-provided raw screenshots (no simulator/emulator required), and verify `capture` succeeds using only provided files when no simulator/emulator is available
- [x] 3.4 Verify `capture` never fabricates a placeholder image when a requested screen cannot be captured — it must report the gap instead

## 4. `screenshots plan`

- [x] 4.1 Implement manifest generation that maps captured screenshots to features, headlines, and subheadlines, and verify each generated `screens` entry's `source` matches an existing captured file
- [x] 4.2 Cross-check generated copy against `.publisher/app-facts.json` capability evidence, and verify a fixture attempting to headline an unevidenced feature is rejected or flagged
- [x] 4.3 Verify generated manifests validate against `schemas/screenshot-manifest.schema.json`

## 5. `screenshots render`

- [x] 5.1 Add Playwright (Chromium) as a project dependency and implement a renderer that navigates to a template file, injects data via `window.__APP_SCREENSHOT_DATA__`/`setScreenshotData`, and screenshots the poster element at the template's declared canvas size, and verify a fixture manifest produces one PNG per `screens` entry
- [x] 5.2 Verify rendering with the `bold-hero` (ported template1) and `clean-minimal` (ported template2) templates each produces output visually consistent with driving the original file directly in a browser
- [x] 5.3 Implement support for template2's optional fields (`bezelRotation`, `screenshotFit`, `screenshotPosition`, show/hide toggles) when present in a manifest entry, and verify a fixture exercising each optional field changes the `clean-minimal` output accordingly while being safely ignored by `bold-hero`
- [x] 5.4 Verify re-running `render` with an unchanged manifest, screenshots, and templates produces equivalent PNG output (determinism check)
- [x] 5.5 Implement a clear render-time error (not a fabricated placeholder) when a manifest entry's screenshot file is missing, and verify this with a fixture

## 6. `screenshots validate`

- [x] 6.1 Implement file-existence, PNG-format, and required-dimension checks against target platform/device requirements, and verify each against fixtures for a passing and a failing case
- [x] 6.2 Implement expected-image-count checking against the manifest, and verify a fixture with a missing render is reported as a blocking shortfall
- [x] 6.3 Implement text-overflow detection at render time (DOM measurement) persisted for `validate` to read, and verify a fixture with deliberately overlong copy is flagged
- [x] 6.4 Verify a validation failure is reported as blocking (not a warning) consistent with the PRD's failure-handling rule

## 7. End-to-end verification

- [x] 7.1 Run `capture` (with provided raw screenshots) -> `plan` -> `render` -> `validate` end-to-end for both templates against a real app's screenshots, and confirm a fully validated PNG set is produced
- [x] 7.2 Confirm no step in this pipeline performs a store upload or any ASC/GPC/EAS network call
