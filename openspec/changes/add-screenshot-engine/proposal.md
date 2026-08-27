## Why

PRD goal G8 requires store screenshot rendering to be deterministic: real app screenshots, structured manifests, reusable HTML/CSS templates, device bezels, Playwright/Chromium rendering, and PNG validation — never an AI-invented UI and never a manual pixel editor (non-goal, section 4). Two hand-built HTML templates already exist at the repo root (`app-store-dynamic-template1.html`, `app-store-dynamic-template2.html`) that already implement exactly this renderer contract — a `window.setScreenshotData(...)` injection API over a fixed 1290×2796 phone-bezel poster — so this change turns them into the first entries of Zapp's screenshot template pack and builds the capture → plan → render → validate pipeline (FR-8–FR-11) around them, instead of leaving screenshot generation as an unspecified external "creative pipeline hook".

## What Changes

- Add `zapp screenshots capture`: collects raw app screenshots from iOS Simulator, Android Emulator, automated navigation scripts, or developer-provided raw files (FR-8). Automated navigation may be phased in; the command must not depend on an interactive screenshot editor.
- Add `zapp screenshots plan`: an AI-produced manifest (FR-9) of the shape `{ template, screens: [{ source, feature, headline, subheadline }] }`, using only real app screens, never inventing UI or claiming unsupported features, and using only verified facts from `.publisher/app-facts.json` (produced by `add-project-discovery`) for copy.
- Add `zapp screenshots render`: the deterministic pipeline manifest → HTML/CSS template → inject screenshot → inject copy → apply bezel → Playwright/Chromium → PNG (FR-10).
- Add `zapp screenshots validate`: checks file existence, PNG format, required dimensions, image count, rendering errors, text overflow, and target platform/device requirements (FR-11).
- Register `app-store-dynamic-template1.html` and `app-store-dynamic-template2.html` as the first two entries of the initial template pack (PRD section 10 names five target styles: `clean-minimal`, `bold-hero`, `premium`, `kids-fun`, `feature-focus`); relocate them under `src/screenshots/templates/` and formalize the `window.setScreenshotData({ badge, title, description, screenshot, statusTime, bezelRotation?, screenshotFit?, screenshotPosition?, showStatusBar?, showSignal?, showBattery?, showDynamicIsland? })` contract both already implement as the required template interface every template pack entry must satisfy.
- Define the template-pack interface (canvas size, required DOM hooks, `setScreenshotData` field contract) so future templates (`premium`, `kids-fun`, `feature-focus`, etc.) can be added without changing the renderer.

## Capabilities

### New Capabilities
- `screenshots/capture`: sourcing raw app screenshots from simulator, emulator, automated navigation, or provided files.
- `screenshots/planning`: the AI-authored screenshot manifest schema and its real-screens/no-invention/verified-facts constraints.
- `screenshots/rendering`: the manifest-to-PNG Playwright/Chromium render pipeline and the template-pack interface (including the two existing HTML templates as its first entries).
- `screenshots/validation`: post-render PNG/dimension/count/overflow/platform-requirement validation.

### Modified Capabilities
(none — no existing specs in `openspec/specs/` yet to modify)

## Impact

- New CLI commands: `zapp screenshots capture|plan|render|validate`.
- New modules under `src/screenshots/{templates,renderer,assets}` per PRD section 12; `app-store-dynamic-template1.html` and `app-store-dynamic-template2.html` move from the repo root into `src/screenshots/templates/` and become the `clean-minimal`/`bold-hero`-equivalent starting pair (exact style-name mapping decided in design.md).
- New dependency: Playwright (Chromium) for headless rendering.
- New schema: `schemas/screenshot-manifest.schema.json` (FR-9's manifest shape).
- Depends on `.publisher/app-facts.json` and evidence records from `add-project-discovery` for planning copy — `plan` must not fabricate a feature/claim not backed by verified facts.
- Does not implement store upload of the rendered screenshots (that belongs to the iOS/Android publishing changes, which consume this change's validated PNG output).
