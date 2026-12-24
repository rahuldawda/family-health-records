#!/usr/bin/env bash
# STORY-015 (security): every window of our app must carry FLAG_SECURE while health data is on screen. A React Native Modal is a window of its own, so the activity's flag proves nothing about it.
# Reads `adb shell dumpsys window windows` (or a saved dump, for the self-test). Fails closed: too few windows, a window without SECURE, or a window whose flags cannot be read.
# The dump's layout ("Window #n Window{..}:" blocks with "fl=NAMES" inside) is not yet confirmed on the API 36 emulator: the lines read are printed, so the first CI run shows them.
# They hold window names and flag names only. usage: assert-secure-windows.sh <minimum number of our windows> [dump file]
set -euo pipefail
min="${1:?usage: assert-secure-windows.sh <min windows> [dump file]}"
app="${APP_ID:-dev.fhr.app}"
if [ -n "${2:-}" ]; then
  dump="$(cat "$2")"
else
  dump="$(timeout 30 adb shell dumpsys window windows)"
fi

tr -d '\r' <<< "${dump}" | awk -v app="${app}" -v min="${min}" '
  function flush() {
    if (head != "" && ours) {
      n++
      state = !read_flags ? "flags not read" : (secure ? "SECURE" : "NOT SECURE")
      print "  " state ": " head
      if (flags != "") print "    fl=" flags
      if (!read_flags || !secure) bad++
    }
    head = ""; ours = 0; read_flags = 0; secure = 0; flags = ""
  }
  /^[ \t]*Window #[0-9]+ Window\{/ { flush(); head = $0; sub(/^[ \t]+/, "", head); if (index(head, " " app "/")) ours = 1; next }
  head == "" { next }
  index($0 " ", " package=" app " ") { ours = 1 }
  {
    line = " " $0
    if (match(line, /[ \t{]fl=/)) {
      seg = substr(line, RSTART + RLENGTH)
      sub(/[ \t]+[A-Za-z]+=.*$/, "", seg)
      sub(/}.*$/, "", seg)
      read_flags = 1
      flags = seg
      if (index(" " seg " ", " SECURE ")) secure = 1
    }
  }
  END {
    flush()
    if (n < min) { print "::error title=Secure window check::found " (n + 0) " windows of " app ", expected at least " min; exit 1 }
    if (bad) { print "::error title=Secure window check::" bad " of " n " windows of " app " are not shown to be FLAG_SECURE"; exit 1 }
    print "assert-secure-windows: ok (" n " windows, all SECURE)"
  }
'
