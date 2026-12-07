#!/usr/bin/env bash
# Install the app-publish kit.
#
#   ./install.sh --claude                 Claude Code: skill + /app-publish, user-wide (~/.claude)
#   ./install.sh --codex                  Codex: skill + /prompts:app-publish, user-wide (~/.codex)
#   ./install.sh --app <expo-app-path>    copy scripts/publish.sh and ignore rules into the app
#   ./install.sh --app <path> --claude    also install skill + /app-publish into the app's .claude/
#
# Overrides (for testing or non-default homes):
#   CLAUDE_CONFIG_DIR  default ~/.claude
#   CODEX_HOME         default ~/.codex
#   --dry-run          print what would be copied
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
CLAUDE=0; CODEX=0; APP=""; DRY=0

usage() {
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --claude) CLAUDE=1;;
    --codex) CODEX=1;;
    --app) APP="${2:?--app needs a path}"; shift;;
    --dry-run) DRY=1;;
    -h|--help) usage 0;;
    *) echo "unknown option: $1" >&2; usage 2;;
  esac
  shift
done
if [ "$CLAUDE" = 0 ] && [ "$CODEX" = 0 ] && [ -z "$APP" ]; then usage 2; fi

run() { if [ "$DRY" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }

# copy_file SRC DEST: create the parent dir, then copy
copy_file() {
  run mkdir -p "$(dirname "$2")"
  run cp "$1" "$2"
  echo "  installed $2"
}

SKILL_SRC="$KIT/skills/app-publish/SKILL.md"
CMD_SRC="$KIT/commands/app-publish.md"
PUBLISH_SRC="$KIT/scripts/publish.sh"

install_claude() {  # $1 = .claude directory
  echo "Claude Code -> $1"
  copy_file "$SKILL_SRC" "$1/skills/app-publish/SKILL.md"
  copy_file "$CMD_SRC" "$1/commands/app-publish.md"
}

install_codex() {  # user-wide Codex home
  local home="${CODEX_HOME:-$HOME/.codex}"
  echo "Codex -> $home"
  copy_file "$SKILL_SRC" "$home/skills/app-publish/SKILL.md"
  # Codex custom prompts are deprecated in favour of skills; kept so /prompts:app-publish also works.
  copy_file "$CMD_SRC" "$home/prompts/app-publish.md"
}

install_app() {  # $1 = Expo app root
  local app="$1"
  if [ ! -f "$app/app.config.ts" ] && [ ! -f "$app/app.config.js" ] && [ ! -f "$app/app.json" ]; then
    echo "stop: $app has no app.config.ts / app.config.js / app.json. Is it an Expo app?" >&2
    exit 1
  fi
  echo "Expo app -> $app"
  copy_file "$PUBLISH_SRC" "$app/scripts/publish.sh"
  run chmod +x "$app/scripts/publish.sh"

  local gi="$app/.gitignore"
  if [ "$DRY" = 0 ]; then
    touch "$gi"
    add_ignore() { grep -qxF "$1" "$gi" || echo "$1" >> "$gi"; }
    add_ignore "# store publishing (app-publish kit)"
    add_ignore ".asc/"
    add_ignore "store/raw/"
    add_ignore "*.jks"
    add_ignore "*.keystore"
    add_ignore ".env"
    add_ignore "keystore_credentials.txt"
  else
    echo "[dry-run] would add ignore rules to $gi"
  fi
}

if [ -n "$APP" ]; then
  APP="$(cd "$APP" && pwd)"
  install_app "$APP"
  if [ "$CLAUDE" = 1 ]; then install_claude "$APP/.claude"; fi
  if [ "$CODEX" = 1 ]; then
    echo "note: --codex installs user-wide only (into \$CODEX_HOME). Run ./install.sh --codex on its own."
    install_codex
  fi
else
  if [ "$CLAUDE" = 1 ]; then install_claude "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; fi
  if [ "$CODEX" = 1 ]; then install_codex; fi
fi

echo ""
echo "done. Next:"
if [ -n "$APP" ]; then
  echo "  cd $APP && scripts/publish.sh init"
fi
if [ "$CLAUDE" = 1 ]; then echo "  Claude Code: type /app-publish, or ask for the app-publish skill"; fi
if [ "$CODEX" = 1 ]; then echo "  Codex: type \$app-publish (skill) or /prompts:app-publish"; fi
