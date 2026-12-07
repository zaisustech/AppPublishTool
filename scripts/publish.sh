#!/usr/bin/env bash
# Store publishing for an Expo app. Run from the app root (this script lives in <app>/scripts/).
#
#   scripts/publish.sh init                       create/update store/app.json from app.config.ts (or app.json)
#   scripts/publish.sh sync-meta [--platform P]   push listing text only (no builds, no screenshots)
#   scripts/publish.sh screenshots [--platform P] upload designed iOS screenshots (5-10 images)
#   scripts/publish.sh deploy [--platform P] [--submit] [--dry-run]
#                                                 metadata -> screenshots -> build -> upload (per platform)
#
#   P = ios | android | both (default both)
#   --submit   only when the owner asked to submit for review / release
#   --dry-run  show what would happen, change nothing
#   --allow-todo  push even if store/app.json still has TODO fields
#
# Secrets come from env, never from files in git: ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD,
# ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD, PLAY_JSON_KEY. The iOS side uses the asc CLI's own API key.
set -euo pipefail
export LANG=en_US.UTF-8
cd "$(dirname "$0")/.."

usage() {
  sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

CMD="${1:-}"
if [ $# -gt 0 ]; then shift; fi
PLATFORM=both; SUBMIT=0; DRY=0; ALLOW_TODO=0
while [ $# -gt 0 ]; do
  case "$1" in
    --platform) PLATFORM="${2:?--platform needs ios|android|both}"; shift;;
    --submit) SUBMIT=1;;
    --dry-run) DRY=1;;
    --allow-todo) ALLOW_TODO=1;;
    -h|--help) usage 0;;
    *) echo "unknown option: $1" >&2; usage 2;;
  esac
  shift
done
case "$PLATFORM" in ios|android|both) ;; *) echo "--platform must be ios|android|both" >&2; exit 2;; esac
want() { [ "$PLATFORM" = both ] || [ "$PLATFORM" = "$1" ]; }

# Read one dotted key from store/app.json, e.g. ios.appId
cfg_get() {
  python3 -I -c "import json,sys;d=json.load(open('store/app.json'))
for k in sys.argv[1].split('.'): d=d[k]
print(d)" "$1"
}

load_cfg() {
  [ -f store/app.json ] || { echo "stop: no store/app.json. Run: scripts/publish.sh init" >&2; exit 1; }
  APP_ID=$(cfg_get ios.appId); VERSION=$(cfg_get version); SCHEME=$(cfg_get ios.scheme)
  PKG=$(cfg_get android.package); TRACK=$(cfg_get android.track)
  OUT=.asc/publish; mkdir -p "$OUT"
}

# ---------- init ----------
do_init() {
  python3 -I - <<'PY'
import glob, json, os, re, subprocess, sys

def load_expo():
    r = subprocess.run(['npx', '--no-install', 'expo', 'config', '--type', 'public', '--json'],
                       capture_output=True, text=True)
    if r.returncode == 0 and r.stdout.strip():
        return json.loads(r.stdout), 'expo config (app.config.ts)'
    if os.path.exists('app.json'):
        d = json.load(open('app.json'))
        return d.get('expo', d), 'app.json'
    sys.exit('stop: `expo config` failed and no app.json found:\n' + r.stderr)

def is_empty(v):
    return v in (None, '') or (isinstance(v, str) and 'TODO' in v)

e, source = load_expo()
name = e['name']
version = e['version']
bundle = e.get('ios', {}).get('bundleIdentifier', '')
pkg = e.get('android', {}).get('package', '')
desc = (e.get('description') or '').strip()

path = 'store/app.json'
existed = os.path.exists(path)
s = json.load(open(path)) if existed else {}
changes = []

def put(d, k, v, label):           # derived from the app config: always kept in sync
    if d.get(k) != v:
        changes.append(f'{label}: {d.get(k)!r} -> {v!r}')
        d[k] = v

def fill(d, k, v, label):          # owner text: only fill when empty/TODO, never overwrite
    if k not in d or is_empty(d[k]):
        d[k] = v
        changes.append(f'{label}: filled')

s.setdefault('ios', {}); s.setdefault('android', {})
put(s, 'name', name, 'name')
put(s, 'version', version, 'version')
put(s['ios'], 'bundleId', bundle, 'ios.bundleId')
put(s['android'], 'package', pkg, 'android.package')

ws = glob.glob('ios/*.xcworkspace')
scheme_default = os.path.basename(ws[0]).rsplit('.', 1)[0] if ws else re.sub(r'[^A-Za-z0-9]', '', name)
fill(s['ios'], 'appId', 'TODO: App Store Connect numeric app ID (create the app first)', 'ios.appId')
fill(s['ios'], 'scheme', scheme_default, 'ios.scheme')
fill(s['android'], 'track', 'internal', 'android.track')
s.setdefault('ageRating', {'gambling': False})
s.setdefault('screenshots', {'outDir': 'store/screenshots/en-US/iphone', 'iosDeviceType': 'IPHONE_65'})

loc = s.setdefault('locales', {}).setdefault('en-US', {})
first = re.split(r'(?<=[.!?])\s', desc)[0] if desc else ''
fill(loc, 'title', name[:30], 'title')
fill(loc, 'subtitle', 'TODO: subtitle (max 30 chars)', 'subtitle')
fill(loc, 'shortDescription', first[:80] if desc else 'TODO: short description (max 80 chars)', 'shortDescription')
fill(loc, 'fullDescription', desc or 'TODO: full store description (max 4000 chars)', 'fullDescription')
fill(loc, 'keywords', 'TODO: keywords, comma separated (max 100 chars)', 'keywords')
fill(loc, 'whatsNew', 'Initial release.', 'whatsNew')
for k in ['supportUrl', 'marketingUrl', 'privacyPolicyUrl']:
    fill(loc, k, f'TODO: https URL for {k}', k)
loc.setdefault('promotionalText', '')

os.makedirs('store', exist_ok=True)
with open(path, 'w') as f:
    json.dump(s, f, indent=2, ensure_ascii=False)
    f.write('\n')

print(f"init: read {source} -> {path} ({'updated' if existed else 'created'})")
for c in changes:
    print('  ' + c)

limits = {'title': 30, 'subtitle': 30, 'keywords': 100, 'shortDescription': 80, 'fullDescription': 4000}
for k, lim in limits.items():
    v = loc.get(k, '')
    if isinstance(v, str) and len(v) > lim and not v.startswith('TODO'):
        print(f'  warning: {k} is {len(v)} chars (limit {lim})')

todos = []
def walk(v, p):
    if isinstance(v, dict):
        for k, x in v.items(): walk(x, p + [k])
    elif isinstance(v, str) and 'TODO' in v:
        todos.append('.'.join(p))
walk(s, [])
print(f'{len(todos)} field(s) still TODO (owner fills these; sync-meta/deploy refuse until fixed):')
for t in todos:
    print('  - ' + t)
PY
}

# Refuse to push while TODO placeholders remain for a platform (unless --allow-todo).
check_todo() {
  [ "$ALLOW_TODO" = 1 ] && return 0
  python3 -I - "$1" <<'PY' || { echo "stop: fill the TODO fields in store/app.json (or pass --allow-todo)" >&2; exit 1; }
import json, sys
plat = sys.argv[1]
s = json.load(open('store/app.json'))
skip = {'android'} if plat == 'ios' else {'ios'} if plat == 'android' else set()
bad = []
def walk(v, p):
    if isinstance(v, dict):
        for k, x in v.items():
            if not p and k in skip: continue
            walk(x, p + [k])
    elif isinstance(v, str) and 'TODO' in v:
        bad.append('.'.join(p))
walk(s, [])
for b in bad: print(f'TODO left ({plat}): {b}')
sys.exit(1 if bad else 0)
PY
}

# ---------- shared steps ----------
gen_metadata() {
  python3 -I - <<'PY'
import json, os
d = json.load(open('store/app.json')); v = d['version']
for loc, m in d['locales'].items():
    ios = f'.asc/publish/metadata/ios/version/{v}'; app = '.asc/publish/metadata/ios/app-info'
    os.makedirs(ios, exist_ok=True); os.makedirs(app, exist_ok=True)
    json.dump({k: v2 for k, v2 in ({k: m.get(k, '') for k in ['keywords', 'marketingUrl', 'promotionalText', 'supportUrl', 'whatsNew']} | {'description': m['fullDescription']}).items() if v2},
              open(f'{ios}/{loc}.json', 'w'), indent=2)
    json.dump({k: v2 for k, v2 in {'name': m['title'], 'subtitle': m.get('subtitle', ''), 'privacyPolicyUrl': m.get('privacyPolicyUrl', '')}.items() if v2},
              open(f'{app}/{loc}.json', 'w'), indent=2)
    a = f'.asc/publish/metadata/android/{loc}'; os.makedirs(f'{a}/changelogs', exist_ok=True)
    open(f'{a}/title.txt', 'w').write(m['title'])
    open(f'{a}/short_description.txt', 'w').write(m['shortDescription'])
    open(f'{a}/full_description.txt', 'w').write(m['fullDescription'])
    open(f'{a}/changelogs/default.txt', 'w').write(m.get('whatsNew', ''))
PY
}

ensure_version() {
  [ $DRY = 1 ] && return 0
  asc versions list --app "$APP_ID" --platform IOS 2>/dev/null | grep -q "\"versionString\":\"$VERSION\"" \
    || asc versions create --app "$APP_ID" --version "$VERSION" --platform IOS
}

do_metadata() {
  gen_metadata
  ensure_version
  asc metadata push --app "$APP_ID" --version "$VERSION" --platform IOS --dir "$OUT/metadata/ios" $([ $DRY = 1 ] && echo --dry-run)
  asc age-rating edit --app "$APP_ID" --gambling "$(python3 -I -c "import json;print(str(json.load(open('store/app.json'))['ageRating']['gambling']).lower())")" || true
}

# Android listing text only: no AAB, no images, no release. Safe to run any time.
do_android_meta() {
  gen_metadata
  : "${PLAY_JSON_KEY:?set PLAY_JSON_KEY (service-account json path)}"
  if [ $DRY = 1 ]; then echo "[dry-run] would push Play listing text for $PKG (no release)"; return; fi
  fastlane supply --package_name "$PKG" --json_key "$PLAY_JSON_KEY" \
    --metadata_path "$OUT/metadata/android" \
    --skip_upload_apk --skip_upload_aab --skip_upload_images --skip_upload_screenshots
}

# Upload only. Capture = /app-publish screenshots, design = /app-publish design (both run by Claude).
do_screenshots() {
  local dir="${SCREENSHOTS_DIR:-$(cfg_get screenshots.outDir)}"
  local type; type="$(cfg_get screenshots.iosDeviceType)"
  [ -d "$dir" ] || { echo "stop: no designed screenshots at $dir; run /app-publish screenshots then /app-publish design"; exit 1; }
  local n; n=$(find "$dir" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')
  if [ "$n" -lt 5 ] || [ "$n" -gt 10 ]; then
    echo "stop: $dir has $n PNGs; App Store needs 5 to 10 screenshots per device size" >&2; exit 1
  fi
  ensure_version
  asc screenshots validate --path "$dir" --device-type "$type" || true
  asc screenshots upload --app "$APP_ID" --version "$VERSION" --path "$dir" \
    --device-type "$type" --replace --confirm $([ $DRY = 1 ] && echo --dry-run)
}

do_ios() {
  gen_metadata
  local runner; runner=$(command -v bunx >/dev/null && echo bunx || echo npx)
  [ -d ios ] || $runner expo prebuild --platform ios
  asc publish appstore --app "$APP_ID" --workspace "ios/$SCHEME.xcworkspace" --scheme "$SCHEME" \
    --version "$VERSION" --wait --metadata-dir "$OUT/metadata/ios" \
    $([ $SUBMIT = 1 ] && echo "--submit --confirm") $([ $DRY = 1 ] && echo --dry-run)
}

do_android() {
  gen_metadata
  : "${ANDROID_KEYSTORE_PATH:?set ANDROID_KEYSTORE_PATH}" "${ANDROID_KEYSTORE_PASSWORD:?}" "${ANDROID_KEY_ALIAS:?}" "${ANDROID_KEY_PASSWORD:?}"
  : "${PLAY_JSON_KEY:?set PLAY_JSON_KEY (service-account json path)}"
  if [ $DRY = 1 ]; then echo "[dry-run] would build AAB and upload to Play track=$TRACK"; return; fi
  (bunx expo prebuild --platform android && cd android && ./gradlew bundleRelease)
  fastlane supply --package_name "$PKG" --json_key "$PLAY_JSON_KEY" --track "$TRACK" \
    --aab android/app/build/outputs/bundle/release/app-release.aab \
    --metadata_path "$OUT/metadata/android" --skip_upload_images --skip_upload_screenshots \
    --release_status "$([ $SUBMIT = 1 ] && echo completed || echo draft)"
}

# ---------- subcommands ----------
do_sync_meta() {
  if want ios;     then check_todo ios;     do_metadata; fi
  if want android; then check_todo android; do_android_meta; fi
}

do_screenshots_cmd() {
  if want ios; then check_todo ios; do_screenshots; fi
  if want android; then echo "android screenshots: not automated yet; skipped"; fi
}

do_deploy() {
  if want ios;     then check_todo ios;     do_metadata; do_screenshots; do_ios; fi
  if want android; then check_todo android; do_android; fi
}

case "$CMD" in
  ""|help|-h|--help) usage 0;;
  init)        do_init;;
  sync-meta)   load_cfg; do_sync_meta;;
  screenshots) load_cfg; do_screenshots_cmd;;
  deploy)      load_cfg; do_deploy;;
  *) echo "unknown command: $CMD" >&2; usage 1;;
esac
