# zapp

Local-first TypeScript CLI for publishing an Expo/React Native app to the iOS App Store and Google Play.

## Core commands

```bash
zapp discover
zapp doctor
zapp plan
zapp apply --confirm
```

## iOS metadata

`zapp` validates and pushes canonical iOS metadata from:

```text
store/ios/metadata/
├── app-info/<locale>.json
└── version/<versionString>/<locale>.json
```

Use:

```bash
zapp metadata plan
zapp metadata apply
zapp metadata apply --confirm
```

## iOS App Store build mode

Default build mode is EAS. For local iOS App Store upload flow:

```bash
zapp build --platform ios --mode app-store
zapp build --platform ios --mode app-store --confirm
```

Useful flags:

```bash
zapp build --platform ios --mode app-store --verbose
zapp build --platform ios --mode app-store --ipa ./MyApp.ipa --confirm
zapp build --platform ios --mode app-store --ipa ./MyApp.ipa --upload-only --confirm
```

`--verbose` prints stage-level progress:

- `archive`
- `export`
- `upload`
- `waiting-for-build`
- `attach-to-version`

Structured iOS app-store status codes include:

- `upload_succeeded_but_attach_failed`
- `build_uploaded_missing_compliance`
- `existing_version_not_editable`
- `upload_only_requires_api_key`
- `upload_only_requires_ipa`

Current limitation:

- `--upload-only` is implemented for existing `--ipa` uploads.
- `zapp submit --platform ios --mode app-store` is intentionally explicit but not fully implemented yet; today it returns `ios_submit_not_supported`.

## Android / EAS

Standard EAS flows remain:

```bash
zapp build --platform ios
zapp build --platform android
zapp submit --platform ios
zapp submit --platform android
zapp status --platform ios
zapp status --platform android
```

## Notes

- Run iOS prebuild before a local native release if `app.json` changed:

```bash
bunx expo prebuild --platform ios
```

- For export compliance, ensure `expo.ios.infoPlist.ITSAppUsesNonExemptEncryption` is set correctly and synced into native iOS before the next upload.
