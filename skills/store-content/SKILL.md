---
name: store-content
description: Generate App Store / Google Play store listing content for an Expo/React Native app, writing it into the real local metadata files that `zapp metadata plan` and `zapp metadata apply` validate and push. Use when the user asks to write store listing copy, app description, keywords, release notes, or "What's New" text for iOS or Android.
compatibility: Requires `.publisher/app-facts.json` to exist (run `zapp discover` first if it doesn't) in the target Expo/React Native project's root. For screenshot headline/subheadline/badge copy specifically, use `store-screenshots` instead — this skill defers to it rather than duplicating its rules.
---

You (Claude) write the store listing text — title, subtitle, description, keywords, release notes — grounded in the app's actual, evidenced capabilities, in the exact local file format each platform's real pipeline (`zapp metadata plan`/`zapp metadata apply`) expects. You never invent a feature the app doesn't have, and you never write content in a shape that doesn't match what will actually be validated and pushed.

## Hard rules (do not violate these)

1. **Never claim a feature with no evidence.** Every capability referenced in generated copy must appear in `.publisher/app-facts.json`'s `capabilities` array with `installed`, `imported`, `configured`, or `used` set to `true` — the identical rule `skills/store-screenshots` already applies to screenshot headlines, applied here to title/subtitle/description/keywords/release-notes copy too. If the evidence isn't there yet, use `skills/app-analysis` to look for it before writing the copy anyway.
2. **Screenshot copy is not this skill's job.** For headline/subheadline/badge text on rendered screenshots, follow `skills/store-screenshots/SKILL.md` — don't restate or reinvent those rules here.
3. **Write into the real local file format for each platform exactly** — see below. Never invent a field, a different file name, or a JSON structure where the real tool expects plain text (or vice versa).
4. **Respect each platform's real length limits** when writing, rather than relying on `zapp metadata plan` to catch an oversized value after the fact.
5. **Keep copy store-compliant**: no unsupported superlatives, no legal/medical/financial claims you can't back with evidence.

## iOS canonical metadata tree

Write iOS metadata into the real canonical layout:

```text
store/ios/metadata/
├── app-info/<locale>.json
└── version/<versionString>/<locale>.json
```

Examples:

- `store/ios/metadata/app-info/en-US.json`
- `store/ios/metadata/version/1.0.0/en-US.json`

Each file is one JSON object matching the corresponding schema exactly.

**`app-info/<locale>.json`** (persists across versions — app name/subtitle/privacy policy fields):
```json
{
  "name": "App name",
  "subtitle": "Short tagline",
  "privacyPolicyUrl": "https://example.com/privacy",
  "privacyChoicesUrl": "https://example.com/privacy-choices",
  "privacyPolicyText": "Privacy policy summary text if the app uses it"
}
```
- `name`: **max 30 characters** (real ASC limit).
- `subtitle`: **max 30 characters** (real ASC limit).
- `privacyPolicyUrl`: a real URL.
- `privacyChoicesUrl`: a real URL when the project has a distinct privacy choices page.
- `privacyPolicyText`: plain text only if the app really uses an inline policy field; do not invent one.

**`version/<versionString>/<locale>.json`** (per-version — description/keywords/what's new):
```json
{
  "description": "Full app description",
  "keywords": "keyword1,keyword2,keyword3",
  "marketingUrl": "https://example.com",
  "supportUrl": "https://example.com/support",
  "promotionalText": "Short promotional blurb, can change without a new version",
  "whatsNew": "Release notes for this version"
}
```
All six fields are optional — only write the ones you have real content for. `keywords` is comma-separated, no spaces needed around commas.

## Android: `store/android/metadata/<package>/listings/<locale>/{title.txt,short_description.txt,full_description.txt,video.txt}`

`<package>` is the app's real Android package name (`.publisher/app-facts.json`'s `platforms.android.packageName.value`). One plain-text file per field per locale — **not JSON**. Real Play Console limits (from `gpc`'s own validation, confirmed against its source):

| File | Limit | Required |
|---|---|---|
| `title.txt` | 30 characters | yes |
| `short_description.txt` | 80 characters | no |
| `full_description.txt` | 4000 characters | no |
| `video.txt` | a YouTube URL | no |

Write each field's content as the entire contents of its own file — no JSON wrapper, no key name, just the text. Omit a file entirely for a field you have no content for (an empty/absent file is fine; `gpc` reads a missing file as empty).

## Workflow

### 1. Ground yourself in real evidence
Read `.publisher/app-facts.json`. Note every capability with real evidence (`installed`/`imported`/`configured`/`used: true`) — this is the only set of features you're allowed to write copy about. If the app's core purpose or a specific feature isn't clear from the facts file, use `skills/app-analysis` to dig deeper before writing anything — don't fill the gap with a plausible-sounding guess.

### 2. Write per-locale content
For each locale the project targets, write the iOS and/or Android files per the formats above, grounded in what you just read. For iOS, write app-level fields into `app-info/<locale>.json` and version-level fields into `version/<versionString>/<locale>.json`. Keep every claim traceable to real evidence.

### 3. Plan and apply
```bash
zapp metadata plan
zapp metadata apply --confirm
```
`zapp metadata plan` validates both platforms' local files before anything is pushed. For iOS it delegates to the real ASC metadata validator against the canonical tree, and it still validates categories and age rating separately. Fix whatever it flags and re-run `plan` before `apply --confirm`. `zapp metadata apply` without `--confirm` previews the push; `--confirm` actually pushes to App Store Connect / Play Console.

If the user is also preparing an iOS local native upload, the relevant build commands are:

```bash
zapp build --platform ios --mode app-store
zapp build --platform ios --mode app-store --verbose
zapp build --platform ios --mode app-store --ipa ./MyApp.ipa --upload-only --confirm
```

Current iOS app-store limitation: `zapp submit --platform ios --mode app-store` is explicit but not fully implemented yet, so do not promise an attach-only submit flow unless the code has been extended further.

### 4. Report the result
Tell the user which locales/fields were written, and point out anything you couldn't fill in confidently (e.g. no evidenced capability to justify a claim they might expect) rather than silently leaving it blank without explanation.
