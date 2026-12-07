# AppPublishTool

Store publishing (App Store + Google Play) for Expo apps, driven by one shell script and one agent skill.
Works with **Claude Code** (`/app-publish`) and **Codex** (`$app-publish` or `/prompts:app-publish`).

## Install

Clone the repo, then pick what you need:

```bash
./install.sh --claude                      # Claude Code: skill + /app-publish, for all projects
./install.sh --codex                       # Codex: skill + /prompts:app-publish, for all projects
./install.sh --app ~/path/to/expo-app      # copy scripts/publish.sh + ignore rules into one app
./install.sh --app ~/path/to/expo-app --claude   # also add the skill + /app-publish to that app's .claude/
```

Add `--dry-run` to see what would be copied. `CLAUDE_CONFIG_DIR` and `CODEX_HOME` override the default home folders.

Codex custom prompts are deprecated in favour of skills. The installer writes both, so either form works.

## Use (inside an Expo app)

```bash
scripts/publish.sh init                                  # create store/app.json from app.config.ts
# fill the TODO fields in store/app.json (App Store Connect app ID, subtitle, keywords, URLs)
```

Then in the agent:

```text
/app-publish screenshots          # capture 5-10 screens from the iOS simulator
/app-publish design               # turn them into App Store images
/app-publish sync-meta            # push listing text (dry-run first)
/app-publish deploy platform=ios  # metadata, screenshots, build, upload
/app-publish deploy platform=both submit   # only when you want it sent for review or release
```

The same steps work from the shell:

```bash
scripts/publish.sh sync-meta --platform both --dry-run
scripts/publish.sh deploy --platform ios|android|both [--submit] [--dry-run]
```

| Command | What it does |
|---|---|
| `init` | Creates or updates `store/app.json` from `app.config.ts` (or `app.json`). Never overwrites text you wrote. |
| `sync-meta` | Pushes listing text: iOS via `asc`, Android via `fastlane supply` (no release). |
| `screenshots` | Uploads designed iOS screenshots. Requires 5 to 10 PNGs. |
| `deploy` | Metadata, screenshots, build, and upload for the chosen platform(s). |

Flags: `--platform ios|android|both` (default `both`), `--dry-run` (changes nothing), `--submit` (needed to send for review or release), `--allow-todo` (push even with TODO fields left; not recommended).

## What lands in your app's git repo

Everything the kit generates lives under `store/` and can be committed:

| Path | Created by | Commit? |
|---|---|---|
| `store/app.json` | `init` | yes (no secrets) |
| `store/raw/en-US/*.png` | `/app-publish screenshots` | yes |
| `store/screenshots/en-US/iphone/*.png` | `/app-publish design` | yes |
| `store/metadata/**` | `sync-meta`, `deploy` | yes |
| `.asc/` | build logs and artifacts | ignored |
| keystores, `.env`, `keystore_credentials.txt` | you | ignored, never commit |

Apps installed before this change may still have `store/raw/` in `.gitignore`. Delete that line to commit the raw screenshots.

## Requirements

- `asc` (App Store Connect CLI), `fastlane`, `python3`, and Node/npm for `expo config`
- Android: `PLAY_JSON_KEY` plus `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, set in your shell and never committed
- Create the store apps once by hand in App Store Connect and the Play Console, then paste the Apple ID into `store/app.json`

## Repo layout

```text
scripts/publish.sh          the deterministic store tool (copied into each app)
skills/app-publish/SKILL.md the agent skill (shared by Claude and Codex)
commands/app-publish.md     the /app-publish slash command (thin wrapper around the skill)
install.sh                  installs the above into Claude, Codex, or an app
```

## Not in this kit yet

- Android screenshot upload to Play
- App Store categories, pricing, and availability
- Optional HTML templates for screenshot design (described in the skill, not built)
