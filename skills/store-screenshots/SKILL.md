---
name: store-screenshots
description: Generate App Store / Google Play screenshot copy (headline/subheadline/badge) and render final screenshots for an Expo/React Native app using the zapp CLI (init/discover/screenshots capture/plan/render/validate). Use when the user asks to create, write, or generate app store screenshots, screenshot marketing copy, or store listing images for the current project.
compatibility: Requires the `zapp` CLI on PATH (or runnable via `bun bin/zapp.ts` from a Zapp checkout) and .publisher/app-facts.json to exist or be creatable via `zapp discover`, in the target Expo/React Native project's root.
---

Turns real captured app screenshots into finished, store-ready screenshot images with AI-authored copy — using the `zapp` CLI as the deterministic executor. You (Claude) write the copy by looking at the actual screenshots and cross-checking against verified app facts; `zapp` validates and renders. You never invent UI or claim a feature that isn't evidenced.

## Hard rules (do not violate these)

1. **Never invent app UI.** Only use screenshots that actually exist as real captured files under `.publisher/screenshots/raw/`. Never describe or imply a screen you haven't looked at.
2. **Never claim a feature with no evidence.** Every screen's `feature` field must be a capability id that appears in `.publisher/app-facts.json`'s `capabilities` array with `installed`, `imported`, `configured`, or `used` set to `true`. `zapp screenshots plan` enforces this and will reject anything that doesn't — treat a rejection as a signal to fix the copy/feature mapping, not a bug to work around.
3. **Ground copy in what the screenshot actually shows**, not just the feature name. Look at the image before writing headline/subheadline for it.
4. **Keep copy store-compliant**: short, no unsupported superlatives, no legal/medical/financial claims you can't back up from evidence.

## Workflow

### 1. Make sure app facts exist
Check for `.publisher/app-facts.json`. If missing, run:
```bash
zapp discover
```
(or `zapp init`, which also scaffolds the screenshot draft manifest for you — see step 4). Read the resulting `.publisher/app-facts.json` and note every capability with `installed`/`imported`/`configured`/`used` evidence — this is the only set of "feature" values you're allowed to headline.

### 2. Make sure raw screenshots exist
Check `.publisher/screenshots/raw/`. If the user already has screenshots somewhere else in the workspace (a design export folder, simulator output, etc.), import them instead of asking them to copy files manually:
```bash
zapp screenshots capture --from <path-to-existing-screenshots-dir>
```
If screenshots need to come from a running simulator/emulator instead:
```bash
zapp screenshots capture --screens home,onboarding,settings
```
If a requested screen can't be captured by any means, `zapp` reports it as a gap — don't paper over a gap with placeholder art; ask the user for that screen or drop it from the plan.

### 3. Look at each raw screenshot
Read every file in `.publisher/screenshots/raw/` with the Read tool (it can view images directly) before writing any copy for it. Note what's actually on screen.

### 4. Choose a template
Pick from the registered template pack (`src/screenshots/types.ts`'s `TEMPLATE_REGISTRY`):

| id | canvas | screenshot slots | style |
| --- | --- | --- | --- |
| `bold-hero` | 1290x2796 | 1 | dark/violet, title-first |
| `clean-minimal` | 1290x2796 | 1 | warm cream, badge-led centered copy, supports bezelRotation/screenshotFit/screenshotPosition/show-toggles |
| `hero-phone` | 430x932 | 1 | dark warm-brown, phone above stacked copy |
| `two-phones` | 430x932 | 2 | cream, two overlapping phones — needs a second screenshot via `sources: [second.png]` |

Use one template per manifest (all screens in a run share it) unless the user asks for a mixed set, in which case plan/render per template separately.

### 5. Write or update the draft manifest
`zapp init` (if you haven't run it yet) scaffolds `.publisher/screenshots/draft-manifest.json` with one placeholder screen per evidenced capability — `source` values like `TODO-camera.png` and copy like `TODO: headline for Camera`. Otherwise create/edit that file directly. Manifest shape (`schemas/screenshot-manifest.schema.json`):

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
    }
  ]
}
```

For every screen:
- `source` must exactly match a filename in `.publisher/screenshots/raw/`.
- `feature` must be a capability id with evidence in `app-facts.json` (see rule 2 above).
- `headline`/`subheadline` are what you write, grounded in the actual screenshot content.
- `badge` is optional short eyebrow text (e.g. "NEW", "UPDATED").
- For `two-phones`, also set `sources: ["second-screen.png"]` for the second phone.

Replace every `TODO-*` placeholder — never leave one in the file you hand to `zapp screenshots plan`.

### 6. Plan, render, validate
```bash
zapp screenshots plan
zapp screenshots render
zapp screenshots validate
```
If `plan` rejects a screen, it tells you why (usually a missing capture or unevidenced feature) — fix the manifest and rerun `plan`, don't skip straight to `render`. If `validate` fails, read the specific error (dimension mismatch, missing file, text overflow) and address it — a validation failure blocks the set, it is not just a warning.

### 7. Report the result
Rendered PNGs land at `.publisher/screenshots/rendered/<template>/`. Optionally view one with Read to confirm it looks right before telling the user it's done.
