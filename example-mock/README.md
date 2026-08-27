# example-mock

A minimal, self-contained Expo project used to try out the `zapp` screenshot
pipeline against all four templates at once, without needing a real app.

- `app.json` / `package.json` — a tiny Expo project with `expo-camera` as a
  real, evidenced dependency (installed, imported, and called from
  `src/camera.ts`), so `zapp discover` has genuine capability evidence to
  work with instead of an empty project.
- `screenshots-raw/*.png` — a set of generic and real-world mock screenshots,
  committed as fixtures so this workspace works out of the box.
- `.publisher/` holds only JSON pipeline state (`app-facts.json`,
  `manifest.json`) — regenerable, gitignored, never binary content. Raw
  captures and rendered previews both live outside it. There is a single
  manifest file used at every stage (scaffolded, edited, planned, rendered)
  — no separate draft or telemetry file.

## Try it

```bash
cd example-mock
zapp discover
zapp screenshots capture
zapp screenshots plan
zapp screenshots render
zapp screenshots validate
```

`.publisher/manifest.json` is already filled in with four
screens — one per template (`bold-hero`, `clean-minimal`, `hero-phone`,
`two-phones`) — including a `two-phones` entry using `sources` for its second
screenshot slot. Edit it to try different copy, templates, or optional fields
(`showStatusBar`, `bezelRotation`, `screenshotFit`, ...); rerun `plan` →
`render` → `validate` to see the result. `render` writes each screen's result
(`rendered: { path, template, textOverflow, sourceUpscaleFactor }`, a
workspace-relative path) directly back into this same file.

Every screen also gets a `gradientColors: [start, end]` background override.
If a screen doesn't set its own, `zapp screenshots plan` fills in a
randomized pair (written back into the manifest, so it's visible/editable)
suited to that screen's resolved template — pale pastel tones for the three
light-themed templates, deep dark tones for `hero-phone`. Set it explicitly
per screen to pick specific colors instead.

`sourceUpscaleFactor` is how much the source screenshot had to be scaled up
to fill its template slot. `object-fit` scales uniformly — it never distorts
proportions — but a small source scaled up a lot looks soft rather than
distorted, which can be mistaken for a template bug. `zapp screenshots
validate` reports a non-blocking `⚠` warning whenever a screen's factor
exceeds 1.5x; it never affects `valid`. The fix for a soft screenshot is a
higher-resolution capture, not a template change.

Rendered PNGs land flat in `screenshots-preview/` (gitignored, regenerable) —
no per-template subfolder, one file per screen, named from its own headline
(e.g. `see-it-clearly-1.png`; no usable headline falls back to
`unknown-title-<n>.png`). Re-rendering removes any `.png` left in that
directory from a previous render that's no longer part of the current one.

Change where raw/output live with:
```bash
zapp config show
zapp config set-screenshots-raw-dir <dir>
zapp config set-screenshots-output-dir <dir>
```
or override either for a single run with `--raw-dir <dir>` / `--output-dir <dir>`
on `capture`/`plan`/`render`.
