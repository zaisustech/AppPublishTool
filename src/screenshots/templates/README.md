# Template pack interface

Every entry in the screenshot template pack is a single self-contained HTML file
(inline `<style>`/`<script>`, no external assets) that the renderer drives the
same way regardless of which template is selected.

## Contract every template implements

- **Fixed canvas size**, declared per-template in `src/screenshots/types.ts`'s
  `TEMPLATE_REGISTRY` (`canvasWidth`/`canvasHeight`) — `bold-hero`/`clean-minimal`
  render at `1290x2796` (App Store screenshot pixel requirement); `hero-phone`/
  `two-phones` render at their native `430x932` (iPhone logical-point mockup
  size). The renderer reads each template's declared size rather than assuming
  a single global one.
- **A declared poster selector** (`posterSelector` in the registry) — the CSS
  selector for the root element the renderer screenshots. `bold-hero`/
  `clean-minimal` use `.poster`; `hero-phone`/`two-phones` use `.artboard`.
- **`window.setScreenshotData(data)`.** The one entry point the renderer calls
  to inject content. It accepts at least:
  - `badge` (string)
  - `title` (string, HTML allowed for `<br>` / inline spans)
  - `description` (string, plain text)
  - `screenshot` (path/URL to the real captured app screenshot)
  - `statusTime` (string, e.g. `"9:41"`)
- **Auto-apply hook.** Every template reads `window.__APP_SCREENSHOT_DATA__`
  (if present) before its own script finishes running, so the renderer can set
  that global via `page.addInitScript` before navigation instead of having to
  call `setScreenshotData` after the page loads.
- **One designated screenshot region per screenshot slot.** The renderer only
  ever places real captured screenshot pixels into these regions — never any
  other part of the page. Most templates have one slot (`screenshotSlots: 1`
  in the registry); `two-phones` has two.

## Optional fields

- `bold-hero` and `clean-minimal` both support `showStatusBar`, `showSignal`,
  `showBattery`, and `showDynamicIsland` — set `showStatusBar: false` whenever
  the injected screenshot already has its own real status bar baked in
  (i.e. almost always, for a genuine device/simulator screenshot), to avoid a
  doubled status bar.
- `clean-minimal` additionally supports `bezelRotation`, `screenshotFit`, and
  `screenshotPosition`.
- `two-phones` additionally supports `screenshot2` (its second screenshot slot,
  populated by the renderer from a manifest screen's `sources[0]`) and
  `screenshotFit` (`"contain"` default, or `"cover"`; applied to both phones).

The renderer always calls `setScreenshotData` with the full field set; a
template that doesn't implement a given optional field simply ignores it.
Templates are never required to implement every optional field identically.
`statusTime` is accepted but ignored by `hero-phone`'s and `two-phones`'
status-bar decoration where it isn't wired up (in `two-phones` the status
overlay auto-hides once a real screenshot is injected, so it's moot).

## Multi-image templates

A manifest screen entry's `source` is always its primary/first screenshot.
An optional `sources: string[]` array on the same entry carries any
*additional* screenshots a multi-image template needs — `two-phones` reads
`sources[0]` as its second phone's screenshot. Single-image templates ignore
`sources` entirely. `screenshots capture`/`plan`/`render` all validate every
entry in `sources` the same way they validate `source` (must be a real
captured file) — see `manifestValidation.ts`'s `validateManifestSources` and
`planning.ts`'s `planScreenshots`.

## Text-overflow detection limitation

`screenshots render` flags text overflow by checking whether the `.copy` text
block's bottom edge visually collides with the phone mockup below it (see
`renderer/index.ts`). `bold-hero`/`clean-minimal` wrap their text in a single
`.copy` container this applies to. `hero-phone`/`two-phones` don't use a
`.copy` wrapper (their badge/title/subtitle are separately positioned), so
this check is a no-op (never flags overflow) for them rather than guessing
with an unreliable heuristic — `validate`'s other checks (file existence, PNG
format, dimensions, image count) still apply in full.

## Templates in this pack

| id | file | canvas | slots | notes |
| --- | --- | --- | --- | --- |
| `bold-hero` | `bold-hero/template.html` | 1290x2796 | 1 | Ported from the repo's original `app-store-dynamic-template1.html`. Dark/violet palette, title-first layout. Supports the required field set plus `showStatusBar`/`showSignal`/`showBattery`/`showDynamicIsland`. |
| `clean-minimal` | `clean-minimal/template.html` | 1290x2796 | 1 | Ported from the repo's original `app-store-dynamic-template2.html`. Warm cream/tan palette, badge-led centered copy. Supports the full optional field set, a responsive `.scaler` wrapper, and a `@media print` rule that pins export to the exact canvas size. |
| `hero-phone` | `hero-phone/template.html` | 430x932 | 1 | Ported from the repo's original `app-store-template-hero-phone.html`. Dark warm-brown palette, single centered phone above stacked badge/title/subtitle copy. Original file used its own `window.injectScreenshot(src)` with no copy-injection API; a `setScreenshotData` wrapper was added on top of the unchanged visual design to conform to the template-pack contract. |
| `two-phones` | `two-phones/template.html` | 430x932 | 2 | Ported from the repo's original `app-store-two-phones.html`. Cream palette, two overlapping rotated phones. Original file used its own `window.injectScreenshot(slot, file, fit)` per phone slot with no copy-injection API; a `setScreenshotData` wrapper (with `screenshot`/`screenshot2`) was added on top of the unchanged visual design to conform to the template-pack contract. |

All four ported templates keep their original visual design and CSS
unchanged — porting only added `id` attributes to the text elements and a
`setScreenshotData`/auto-apply wrapper around each template's pre-existing
injection function(s).
