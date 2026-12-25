#!/bin/sh
# STORY-111: the driver of STORY-111-guide-pictures.yaml. Run from the repo root. Leaves the three pictures, without the status and navigation bars, in ${MAESTRO_OUT}/screens/guide.
# Env: MAESTRO_OUT, INVITE_ORIGIN, SUPABASE_DB_URL (scripts/ci/maestro-seed.ts), PKG (default dev.fhr.app).
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
PKG=${PKG:-dev.fhr.app}
out="${MAESTRO_OUT:?}/screens/guide"
mkdir -p "$out"
stamp=$(mktemp)
# a phone of 360x720 dp at 320 dpi: sharper than the CI screen, and the shape of a small phone
trap 'adb shell wm size reset </dev/null || true; adb shell wm density reset </dev/null || true; rm -f "$stamp"' EXIT
trap 'exit 1' HUP INT TERM
adb shell wm size 720x1440
adb shell wm density 320
adb shell cmd uimode night no
adb shell settings put system font_scale 1.0
adb shell am force-stop "$PKG" </dev/null || true # a seed empties the family tables: the app of the flow before must not be reading them
INVITE_LINK=$(node scripts/ci/maestro-seed.ts seed | sed -n 's/^INVITE_LINK=//p')
[ -n "$INVITE_LINK" ] || fail "the seed gave no invite link"
maestro test e2e/mobile/STORY-111-guide-pictures.yaml -e INVITE_LINK="$INVITE_LINK" || fail "STORY-111 flow"
for n in guide-1-sign-in guide-2-invite guide-3-agree; do
  f=$(find . "$MAESTRO_OUT" "$HOME/.maestro" -name "$n.png" -newer "$stamp" -not -path "$out/*" 2>/dev/null | head -n 1)
  [ -n "$f" ] || fail "no picture $n.png was written"
  # off the top: the status bar and the E2E build's own mark under it (40 dp); off the bottom: the navigation bar (24 dp); 2 pixels to a dp
  node scripts/ci/crop-png.mjs "$f" "$out/$n.png" 80 48 || fail "$n.png could not be cut"
  rm -f "$f"
done
echo "ok: STORY-111 pictures in screens/guide"
