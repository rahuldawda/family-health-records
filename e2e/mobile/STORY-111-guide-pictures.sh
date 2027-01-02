#!/bin/sh
# STORY-111: the driver of STORY-111-guide-pictures.yaml. Run from the repo root. Leaves the three pictures, without the status and navigation bars, in ${MAESTRO_OUT}/screens/guide.
# Env: MAESTRO_OUT, INVITE_ORIGIN, SUPABASE_DB_URL (scripts/ci/maestro-seed.ts), PKG (default dev.fhr.app).
set -e
fail() { echo "FAIL: $*" >&2; exit 1; }
PKG=${PKG:-dev.fhr.app}
out="${MAESTRO_OUT:?}/screens/guide"
mkdir -p "$out"
stamp=$(mktemp); xml=$(mktemp); windows=$(mktemp)
# a phone of 360x720 dp at 320 dpi: sharper than the CI screen, and the shape of a small phone
trap 'adb shell wm size reset </dev/null || true; adb shell wm density reset </dev/null || true; rm -f "$stamp" "$xml" "$windows"' EXIT
trap 'exit 1' HUP INT TERM
adb shell wm size 720x1440
adb shell wm density 320
adb shell cmd uimode night no
adb shell settings put system font_scale 1.0
adb shell am force-stop "$PKG" </dev/null || true # a seed empties the family tables: the app of the flow before must not be reading them
INVITE_LINK=$(node scripts/ci/maestro-seed.ts seed | sed -n 's/^INVITE_LINK=//p')
[ -n "$INVITE_LINK" ] || fail "the seed gave no invite link"
# off the top: the status bar and the E2E build's own test text under it (24 and 8 dp, which is where a page of the new look begins); off the bottom: the navigation bar (24 dp); 2 pixels to a dp
TOP=64
BOTTOM=48
size() { node -e 'const b=require("fs").readFileSync(process.argv[1]); console.log(b.readUInt32BE(16)+"x"+b.readUInt32BE(20))' "$1"; }
# why a step failed: Maestro's own error lines and the screen's ids (invite token and any sign-in token taken out)
why() {
  log=$(find "$HOME/.maestro/tests" -name maestro.log -newer "$stamp" 2>/dev/null | sort | tail -n 1)
  [ -n "$log" ] && grep -E 'ERROR|Exception|Caused by|FAILED|Unable' "$log" | grep -v -E 'eyJ|Bearer' | sed -E 's/#t=[A-Za-z0-9_-]+/#t=REDACTED/g' | cut -c1-300 | head -n 30
  bash scripts/ci/failed-flow-snapshot.sh STORY-111-guide-pictures || true
}
step=0
bad=''
for n in guide-1-sign-in guide-2-invite guide-3-agree; do
  step=$((step + 1))
  maestro test e2e/mobile/STORY-111-guide-pictures.yaml -e STEP="$step" -e INVITE_LINK="$INVITE_LINK" || { why; fail "STORY-111 flow, step $step"; }
  f=$(find . "$MAESTRO_OUT" "$HOME/.maestro" -name "$n.png" -newer "$stamp" -not -path "$out/*" 2>/dev/null | head -n 1)
  [ -n "$f" ] || fail "no picture $n.png was written"
  echo "$n: written by takeScreenshot as $f, $(size "$f"), $(wc -c <"$f") bytes"
  adb shell rm -f /sdcard/guide-ui.xml </dev/null >/dev/null 2>&1 || true
  adb shell uiautomator dump /sdcard/guide-ui.xml </dev/null >/dev/null 2>&1 || fail "the screen of $n could not be dumped"
  adb exec-out cat /sdcard/guide-ui.xml </dev/null >"$xml"
  adb shell dumpsys window </dev/null | tr -d '\r' >"$windows"
  height=$(size "$f"); height=${height#*x}
  node scripts/ci/guide-cut-check.mjs "$xml" "$windows" "$height" "$TOP" "$BOTTOM" "$n" || bad="$bad $n"
  node scripts/ci/crop-png.mjs "$f" "$out/$n.png" "$TOP" "$BOTTOM" || fail "$n.png could not be cut"
  echo "$n: cut to $(size "$out/$n.png"), $(wc -c <"$out/$n.png") bytes"
  rm -f "$f"
done
adb shell rm -f /sdcard/guide-ui.xml </dev/null >/dev/null 2>&1 || true
[ -z "$bad" ] || fail "the cut is wrong for:$bad (the FAULT lines above say how)"
echo "ok: STORY-111 pictures in screens/guide"
