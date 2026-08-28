## Context

See `proposal.md` - Why for motivation. Two working templates already exist at the repo root: `app-store-dynamic-template1.html` (dark/violet palette, `#appScreen`/`.screen.has-screen`, no rotation/toggle controls, fixed 1290×2796 canvas) and `app-store-dynamic-template2.html` (warm cream/tan palette, `#appScreen`/`.injectable-screen.has-image`, adds `--bezel-rotation`/`--screenshot-fit`/`--screenshot-position` CSS custom properties, per-element show/hide toggles for status bar/signal/battery/dynamic island, a responsive `.scaler` wrapper with a `@media print` override that pins the export to the exact 1290×2796 canvas). Both already expose a `window.setScreenshotData(data)` function and both auto-apply `window.__APP_SCREENSHOT_DATA__` if present before any script runs — i.e. both already support headless "set data via injected global, then screenshot the page" rendering with no code changes.

## Goals / Non-Goals

**Goals:**
- Define one template-pack interface both existing templates already satisfy, so the renderer never special-cases a specific template.
- Make the manifest -> render -> validate pipeline fully deterministic and screenshot-only (no store upload) in this change.
- Preserve the two existing templates' exact visual output when porting them into `src/screenshots/templates/`.

**Non-Goals:**
- Building new template styles (`premium`, `kids-fun`, `feature-focus`) — only the two existing templates are ported/wired up now; the interface is designed to admit more later without renderer changes.
- Store upload of rendered screenshots — that is iOS/Android publishing workflow scope.
- Automated in-app navigation to reach every screen — `screenshots capture` supports it as an extension point but this change does not implement a navigation engine; developer-provided raw screenshots are the primary supported path.

## Decisions

- **Template-pack interface = the superset of what template2 already does, template1 conforms to a subset.** Standardize on: fixed canvas size (`1290×2796` for the initial pair, per-template configurable), a single `window.setScreenshotData(data)` entry point, a designated single DOM node that receives the screenshot image, and an auto-apply hook via `window.__APP_SCREENSHOT_DATA__`. Optional fields (`bezelRotation`, `screenshotFit`, `screenshotPosition`, `showStatusBar`, `showSignal`, `showBattery`, `showDynamicIsland`) are supported by template2 and are no-ops (ignored) if a template (like template1) doesn't implement them — the renderer always calls `setScreenshotData` with the full field set and lets each template pick what it uses. Alternative considered: force every template to support every optional field identically — rejected, since it would require modifying template1 just to add unused toggle plumbing before this change even ships its own value (rendering + validation).
- **Injection is via `window.__APP_SCREENSHOT_DATA__` + Playwright `page.evaluate`/`addInitScript`, not query params or server templating.** Both templates already read this global before executing their own script, so Playwright can `addInitScript` to set it before navigation, or navigate then call `page.evaluate(() => window.setScreenshotData(data))` directly — either works with zero template changes. Alternative considered: templating the HTML server-side (string-replace placeholders) — rejected because it would require maintaining a second injection mechanism alongside the JS API the templates already implement, doubling the surface that must stay in sync.
- **Screenshot capture is scored to Playwright's exact canvas, not a browser viewport screenshot.** Render by setting the Playwright viewport (or page size) to the template's declared canvas size (`1290×2796`) and screenshotting the `.poster`/root element directly, relying on template2's existing `@media print` rule (and an equivalent fixed-size path for template1, which has no responsive scaler) to guarantee pixel-exact output regardless of host display scaling.
- **Manifest -> template selection is by template id string** (e.g. `"clean-minimal"`, `"bold-hero"`) resolved to a file path in `src/screenshots/templates/`, matching PRD section 9's example manifest (`"template": "kids-fun"`). This change's two ported templates are registered under two of the five PRD-named ids; design assigns template1 (dark, editorial, high-contrast look) to `bold-hero` and template2 (warm, badge-led, centered-copy look) to `clean-minimal`, as the closest descriptive fit — this naming is cosmetic and does not affect the interface.
- **Validation runs as a separate pass over already-rendered PNGs**, not inline during render, so a manifest/template can be fixed and only the affected files re-rendered and re-validated, rather than re-running the whole pipeline. Uses a PNG-parsing check (format/dimensions) plus a text-overflow heuristic computed at render time from the template's DOM (e.g. checking `scrollHeight`/`scrollWidth` against the container before the screenshot is taken) and persisted alongside the PNG for `validate` to read.

## Risks / Trade-offs

- [Optional per-template fields (rotation/toggles) are only implemented by template2 today] → Mitigate by keeping those fields optional/ignorable in the interface (per the Decisions section) rather than requiring template1 to implement them before this change ships.
- [Playwright/Chromium adds a nontrivial dependency and requires a browser binary download in CI/dev environments] → Accepted as a direct requirement of PRD goal G8 (Playwright/Chromium is explicitly mandated); `doctor` (from `add-project-discovery`) is the natural place a later change adds a Playwright-availability check.
- [Text-overflow detection via DOM measurement can have false negatives for font-rendering edge cases across OSes] → Mitigate by pinning a bundled/consistent font stack in the templates (already the case — both use a system-ui/Inter fallback stack) and running Playwright in a controlled headless Chromium rather than the host's default browser.
- [Relocating the two HTML files from repo root into `src/screenshots/templates/` could silently change behavior if any implicit relative path assumption exists] → Mitigate by keeping both files self-contained (they already are: inline `<style>`/`<script>`, no relative asset references), so the move is a pure file relocation with no path rewrites needed; tasks.md includes an explicit visual-parity check after the move.

## Migration Plan

- Move `app-store-dynamic-template1.html` and `app-store-dynamic-template2.html` from the repo root to `src/screenshots/templates/` (new location TBD exact filenames during implementation, e.g. `bold-hero/template.html` and `clean-minimal/template.html`) as part of this change's tasks — not before, so history/context stays attached to the change that formalizes them as a template pack.
- No rollback complexity: this is new, additive functionality with no prior screenshot pipeline to migrate away from.
