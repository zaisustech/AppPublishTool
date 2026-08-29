---
name: store-screenshots
description: Generate App Store / Google Play screenshot copy (headline/subheadline/badge) and render final screenshots for an Expo/React Native app using the zapp CLI (init/discover/screenshots capture/plan/render/validate/upload). Use when the user asks to create, write, or generate app store screenshots, screenshot marketing copy, or store listing images for the current project.
compatibility: Requires the `zapp` CLI on PATH (install with `npm link` from the repo, then `zapp install` for asc/gpc) and .publisher/app-facts.json to exist or be creatable via `zapp discover`, in the target Expo/React Native project's root.
---

Turns real captured app screenshots into finished, store-ready screenshot images with AI-authored copy — using the `zapp` CLI as the deterministic executor. You (Claude) write the copy by looking at the actual screenshots and cross-checking against verified app facts; `zapp` validates, renders, and uploads. You never invent UI or claim a feature that isn't evidenced.

This skill covers screenshot headline/subheadline/badge copy specifically. For store listing title/subtitle/description/keywords/release-notes text, use `skills/store-content` instead — it defers back here for screenshot copy rather than duplicating these rules.

## Hard rules (do not violate these)

1. **Never invent app UI.** Only use screenshots that actually exist as real captured files under the raw screenshots directory (`zapp config show` reports its resolved path — default `screenshots-raw/` at the project root). Never describe or imply a screen you haven't looked at.
2. **Never claim a feature with no evidence.** Every screen's `feature` field must be a capability id that appears in `.publisher/app-facts.json`'s `capabilities` array with `installed`, `imported`, `configured`, or `used` set to `true`. `zapp screenshots plan` enforces this and will reject anything that doesn't — treat a rejection as a signal to fix the copy/feature mapping, not a bug to work around. If the evidence you need isn't in the facts file yet, use `skills/app-analysis` to look for it rather than writing the copy anyway.
3. **Ground copy in what the screenshot actually shows**, not just the feature name. Look at the image before writing headline/subheadline for it.
4. **Keep copy store-compliant**: short, no unsupported superlatives, no legal/medical/financial claims you can't back up from evidence.

## Workflow

### 1. Make sure app facts exist
Check for `.publisher/app-facts.json`. If missing, run:
```bash
zapp discover
```
(or `zapp init`, which also scaffolds the screenshot manifest for you — see step 4). Read the resulting `.publisher/app-facts.json` and note every capability with `installed`/`imported`/`configured`/`used` evidence — this is the only set of "feature" values you're allowed to headline.

### 2. Make sure raw screenshots exist
Check the raw screenshots directory (`zapp config show` prints the resolved path; default `screenshots-raw/` at the project root — always outside `.publisher/`, which holds only JSON state). If the user already has screenshots somewhere else in the workspace (a design export folder, simulator output, etc.), import them instead of asking them to copy files manually:
```bash
zapp screenshots capture --from <path-to-existing-screenshots-dir>
```
If screenshots need to come from a running simulator/emulator instead:
```bash
zapp screenshots capture --screens home,onboarding,settings
```
If a requested screen can't be captured by any means, `zapp` reports it as a gap — don't paper over a gap with placeholder art; ask the user for that screen or drop it from the plan. The raw directory itself is configurable (`zapp config set-screenshots-raw-dir <dir>`, or `--raw-dir <dir>` for a one-off override on `capture`/`plan`/`render`) — prefer the persisted config over passing the override to all three separately.

### 3. Look at each raw screenshot
Read every file in the raw screenshots directory with the Read tool (it can view images directly) before writing any copy for it. Note what's actually on screen.

### 4. Choose a template
Pick from the registered template pack (`src/screenshots/types.ts`'s `TEMPLATE_REGISTRY`):

| id | canvas | screenshot slots | style |
| --- | --- | --- | --- |
| `bold-hero` | 1242x2688 | 1 | dark/violet, title-first |
| `clean-minimal` | 1242x2688 | 1 | warm cream, badge-led centered copy, supports bezelRotation/screenshotFit/screenshotPosition/show-toggles |
| `hero-phone` | 430x932 | 1 | dark warm-brown, phone above stacked copy |
| `two-phones` | 430x932 | 2 | cream, two overlapping phones — needs a second screenshot via `sources: [second.png]` |

**Vary the template across screens by default.** A manifest's top-level `template` is only the *default* — each screen can set its own `template` to override it (`schemas/screenshot-manifest.schema.json`). Real store listings usually mix layouts (a hero shot, then detail shots, etc.) rather than repeating one template for every screen. Pick a different template per screen unless the user explicitly asks for a uniform/consistent look across the set, or the content genuinely calls for the same layout repeated (e.g. a strict before/after pair). Choose deliberately based on each screenshot's content and the template's style/canvas — don't literally randomize; use judgment (e.g. a strong single hero screen → `bold-hero`; a two-screen comparison → `two-phones`).

### 5. Write or update the manifest
There is a single manifest file, `.publisher/manifest.json`, used at every stage — no separate draft file. `zapp init` (if you haven't run it yet) scaffolds it with one placeholder screen per evidenced capability — `source` values like `TODO-camera.png` and copy like `TODO: headline for Camera`. Otherwise create/edit that file directly. Manifest shape (`schemas/screenshot-manifest.schema.json`):

```json
{
  "template": "bold-hero",
  "screens": [
    {
      "source": "home.png",
      "feature": "camera",
      "headline": "See it clearly",
      "subheadline": "Right from your camera, every time.",
      "badge": "NEW"
    },
    {
      "source": "settings.png",
      "template": "clean-minimal",
      "feature": "camera",
      "headline": "Tuned to you",
      "subheadline": "Adjust every setting to match how you shoot."
    }
  ]
}
```
The second screen overrides the manifest's `bold-hero` default with `clean-minimal` — that's the normal case, not a special one.

For every screen:
- `source` must exactly match a filename in the raw screenshots directory.
- `feature` must be a capability id with evidence in `app-facts.json` (see rule 2 above).
- `headline`/`subheadline` are what you write, grounded in the actual screenshot content.
- `badge` is optional short eyebrow text (e.g. "NEW", "UPDATED").
- `template` (optional, per screen) overrides the manifest default — this is how you vary templates across the set.
- For a screen using `two-phones`, also set `sources: ["second-screen.png"]` for the second phone.
- `gradientColors` (optional, per screen) is a `[start, end]` CSS color pair for the background gradient. Leave it unset unless the user wants a specific look — `zapp screenshots plan` automatically fills in a randomized pair suited to the resolved template's light/dark theme and writes it back into the manifest.

Replace every `TODO-*` placeholder before running `zapp screenshots plan` — it re-validates the manifest in place and drops (not preserves) any screen that still fails, reporting why to the console.

### 6. Plan, render, validate
```bash
zapp screenshots plan
zapp screenshots render
zapp screenshots validate
```
If `plan` rejects a screen, it tells you why (usually a missing capture or unevidenced feature) — fix the manifest and rerun `plan`, don't skip straight to `render`. If `validate` fails, read the specific error (dimension mismatch, missing file, text overflow) and address it — a validation failure blocks the set, it is not just a warning.

`validate` also prints non-blocking `⚠` warnings, most commonly "source screenshot was scaled up N.Nx to fill its slot". `object-fit` scales uniformly and never distorts proportions, but a small source scaled up a lot (over ~1.5x) looks soft — that softness can read as "stretched" even though nothing is non-uniformly stretched. Don't treat this as a template bug: the fix is a higher-resolution source capture, not template CSS. Report the warning to the user and offer that fix rather than modifying a template that's working correctly.

### 7. Upload to store
```bash
# iOS
zapp screenshots upload --platform ios --version "1.0"

# Android
zapp screenshots upload --platform android

# Both
zapp screenshots upload --platform both --version "1.0"
```

For iOS, `--version` is required (the App Store version string). The upload command:
- Finds the ASC app by bundle identifier from app-facts.json
- Resolves the en-US version localization
- Creates a temporary locale directory structure if needed
- Uploads directly at 1242x2688 — no resize step needed

For Android, the command syncs screenshots to Google Play via `gpc listings images sync`.

Use `--dry-run` to preview before uploading. Use `--replace --confirm` to replace existing screenshots.

### 8. Report the result
Rendered PNGs land flat in `<project root>/screenshots-preview/` by default (`zapp config show` reports the resolved path) — no per-template subfolder, one file per screen, named from its own headline (e.g. `see-it-clearly-1.png`; a screen with no usable headline falls back to `unknown-title-<n>.png`). Re-rendering after editing the manifest removes any file from the previous render that's no longer part of the current one, so the directory always reflects exactly the current manifest. Persist a different location with `zapp config set-screenshots-output-dir <dir>`, or override it for one run with `zapp screenshots render --output-dir <dir>`. Optionally view a rendered PNG with Read to confirm it looks right before telling the user it's done.

## Install zapp

From the AppPublishTool repo:

```bash
git clone <repo-url>
cd AppPublishTool
npm install
npm run build
npm link          # makes `zapp` available globally
zapp install      # installs asc (Homebrew) + gpc (npm)
```

Then in any Expo/React Native project:

```bash
zapp init         # discover project + scaffold manifest
zapp doctor       # check readiness
```
