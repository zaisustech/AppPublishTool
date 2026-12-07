---
name: app-publish
description: Publish an Expo app to the App Store and Google Play. Use when the user asks to set up store listings (init), capture or design store screenshots, sync store metadata, or deploy an iOS or Android build. Subcommands: init | screenshots | design | sync-meta | deploy, with platform ios|android|both and an optional submit.
---

# app-publish

Arguments (when invoked as a slash command): `$ARGUMENTS`. The first word is the subcommand; run only that one. Never submit for review or release unless the owner typed `submit` in the request.

Source of truth: `store/app.json` (listing text, IDs, version) in the app root. `scripts/publish.sh` does the deterministic work. This skill does the judgment work: capturing and designing screenshots.

If `scripts/publish.sh` is missing in the app, stop and tell the owner to run the installer from AppPublishTool: `install.sh --app <app-path>`.

## init
Run `scripts/publish.sh init`. It reads `app.config.ts` (via `expo config`, falling back to `app.json`), creates or updates `store/app.json`, and never overwrites text the owner already wrote. Report what changed and the TODO fields left. Do not invent App Store Connect IDs, URLs, or keywords; leave them as TODO.

## screenshots
Capture raw screenshots into `store/raw/en-US/`:
1. Use the iOS simulator tool (`mcp__Claude_Code_iOS_Simulator__control`): `attach`, then build and launch the app if it is not running. Prefer a 6.5"/6.9" iPhone.
2. Make the data presentable: realistic sample records, light mode, clean status bar (`xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3`), no ad banners or debug overlays.
3. Capture each screen, numbered in marketing order (`01-…png`, `02-…png`).
4. **Between 5 and 10 screens.** Fewer than 5 or more than 10 is a failure: stop and tell the owner which screens to add or drop.
5. Look at every PNG. Redo any with loaders, errors, empty states, keyboard, or debug banners.
6. Use the test login the owner gave. Never invent credentials. Do not design, upload, or commit.

## design
Turn `store/raw/en-US/` into App Store images in `store/screenshots/en-US/iphone/`:
1. One caption per screen, about 5 words, benefit-led and true to the app. Use one consistent background style across the set.
2. Compose each image at an accepted App Store size for IPHONE_65 (1242x2688). Check sizes with `asc screenshots sizes`.
3. Validate with `asc screenshots validate --path <out> --device-type IPHONE_65`.
4. Open each result, fix anything clipped or unreadable, and report the folder.
5. If the built-in frame tooling looks poor, an HTML-template route is possible (one template per layout, screenshot injected, rendered to PNG). Ask the owner before building it.
6. Do not upload or commit.

## sync-meta
Push listing text only (no build, no screenshots, no release):
```bash
scripts/publish.sh sync-meta --platform both --dry-run
scripts/publish.sh sync-meta --platform both        # only after the owner agrees to the dry-run
```
The script refuses while any TODO remains for the chosen platform.

## deploy
Metadata, then screenshots (iOS), then build and upload, per platform:
```bash
scripts/publish.sh deploy --platform ios --dry-run
scripts/publish.sh deploy --platform android --dry-run
# real run only after the dry-run is shown and the owner agrees:
scripts/publish.sh deploy --platform ios --submit      # only if the owner typed "submit"
scripts/publish.sh deploy --platform android           # uploads as a draft unless "submit" was typed
```
`platform` defaults to `both`. Stop at the first failure and report the exact output. Never print or commit secrets. Android screenshots are not automated yet; the script skips them and says so.

## Reporting
For each subcommand, report what ran, what was skipped, and what is blocked (for example TODO fields, a missing App Store Connect app ID, or a missing `PLAY_JSON_KEY`). Do not commit or push.
