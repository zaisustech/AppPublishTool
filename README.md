# zapp

Local-first TypeScript CLI + AI-agent skill suite for publishing an Expo/React Native app to the iOS App Store and Google Play.

## Install

```bash
# From a clone of this repo
git clone <repo-url>
cd AppPublishTool
npm install
npm run build
npm link        # makes `zapp` available globally
```

Then install the platform CLIs:

```bash
zapp install          # installs both asc + gpc
zapp install --only asc   # iOS only
zapp install --only gpc   # Android only
```

- **asc** — [App Store Connect CLI](https://asccli.sh) (Homebrew)
- **gpc** — [Google Play Console CLI](https://github.com/nicholasgasior/gpc) (npm)

## Quick start

```bash
cd my-expo-app
zapp init            # discover project + scaffold manifest
zapp doctor          # check publishing readiness
```

## Screenshot pipeline

```bash
# 1. Import or capture raw screenshots
zapp screenshots capture --from ./my-screenshots

# 2. Write copy in .publisher/manifest.json (headline, subheadline, feature, badge)

# 3. Validate manifest against app facts
zapp screenshots plan

# 4. Render store-ready PNGs (1242x2688 for IPHONE_65)
zapp screenshots render

# 5. Validate dimensions and format
zapp screenshots validate

# 6. Upload to App Store Connect / Google Play
zapp screenshots upload --platform ios --version "1.0"
zapp screenshots upload --platform android
zapp screenshots upload --platform both --version "1.0"
```

Rendered screenshots land in `screenshots-preview/` — flat, headline-named PNGs at **1242x2688** (App Store IPHONE_65 native size). No resize needed before upload.

### Upload flags

| Flag | Purpose |
|------|---------|
| `--platform ios\|android\|both` | Target platform (default: both) |
| `--version <semver>` | App Store version string (required for iOS) |
| `--device-type <type>` | iOS device type (default: IPHONE_65) |
| `--lang <code>` | Android language code (default: en-US) |
| `--replace` | Delete existing screenshots before upload (needs `--confirm`) |
| `--skip-existing` | Skip files already on the store |
| `--dry-run` | Preview without making changes |

## Core commands

```bash
zapp discover        # resolve project facts into .publisher/app-facts.json
zapp doctor          # check environment and publishing readiness
zapp plan            # dry-run: evaluate what a publish would do
zapp apply --confirm # execute CREATE decisions from plan
```

## iOS metadata

`zapp` validates and pushes canonical iOS metadata from:

```text
store/ios/metadata/
├── app-info/<locale>.json
└── version/<versionString>/<locale>.json
```

```bash
zapp metadata plan
zapp metadata apply --confirm
```

## iOS App Store build mode

Default build mode is EAS. For local iOS App Store upload flow:

```bash
zapp build --platform ios --mode app-store --confirm
zapp build --platform ios --mode app-store --ipa ./MyApp.ipa --confirm
zapp build --platform ios --mode app-store --ipa ./MyApp.ipa --upload-only --confirm
```

## Android / EAS

```bash
zapp build --platform android
zapp submit --platform android
zapp status --platform android
```

## Auth

```bash
zapp auth ios                     # configure ASC authentication
zapp auth android --service-account ./key.json
```

## Notes

- Run `bunx expo prebuild --platform ios` before a local native release if `app.json` changed.
- For export compliance, ensure `expo.ios.infoPlist.ITSAppUsesNonExemptEncryption` is set correctly.
