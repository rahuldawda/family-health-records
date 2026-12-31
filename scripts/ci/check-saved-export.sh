#!/usr/bin/env bash
# STORY-087 AC3, checked from the host after e2e/mobile/STORY-087-export.yaml: the archive the app wrote into the folder picked in the system file picker really is on the device.
# Exactly one family-health-records-mine-<day>-<hhmmss>.zip under Download/fhr-export-*, larger than 0 bytes, readable as a zip, with its README. No archive anywhere else in shared storage.
#   check-saved-export.sh [expected-corrections.json]   check, then remove the folder; with a file, corrections.json must hold exactly those entries (STORY-087 AC10)
#   check-saved-export.sh clean    only remove folders left by an earlier run (call before the flow)
# Prints names and sizes only, never file contents.
set -euo pipefail
clean() { adb shell 'rm -rf /sdcard/Download/fhr-export-*' > /dev/null; }
if [ "${1:-}" = "clean" ]; then clean; exit 0; fi
# find exits non-zero on folders the shell may not read; the result decides, not its status
found="$(adb shell 'find /sdcard/ -name "family-health-records-*.zip" 2> /dev/null; true' | tr -d '\r')"
if [ -z "${found}" ]; then echo "::error title=STORY-087 AC3::no archive on the device"; exit 1; fi
if [ "$(printf '%s\n' "${found}" | wc -l)" -ne 1 ] || ! printf '%s\n' "${found}" | grep -Eq '^/sdcard/+Download/fhr-export-[0-9]+/family-health-records-mine-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{6}\.zip$'; then
  echo "::error title=STORY-087 AC3::expected one archive, in the picked folder; found:"; printf '%s\n' "${found}"; exit 1
fi
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
adb pull "${found}" "${tmp}/export.zip" > /dev/null
size="$(stat -c %s "${tmp}/export.zip")"
if [ "${size}" -le 0 ]; then echo "::error title=STORY-087 AC3::the archive is empty (0 bytes): ${found}"; exit 1; fi
if ! unzip -tqq "${tmp}/export.zip" > /dev/null 2>&1; then echo "::error title=STORY-087 AC3::the archive is not a readable zip (${size} bytes): ${found}"; exit 1; fi
# unzip finishes before grep reads: piped into `grep -q`, unzip is cut off at the first match, and pipefail calls that "not found" (job 160347620194)
names="$(unzip -Z1 "${tmp}/export.zip")"
if ! grep -qi 'readme' <<< "${names}"; then echo "::error title=STORY-087 AC3::the archive has no README (${size} bytes)"; exit 1; fi
if ! grep -qx 'corrections.json' <<< "${names}"; then echo "::error title=STORY-087 AC10::the archive has no corrections.json (${size} bytes)"; exit 1; fi
if [ -n "${1:-}" ]; then
  readme="$(unzip -p "${tmp}/export.zip" README.txt)"
  if ! grep -q '^- corrections.json: every correction of your results' <<< "${readme}"; then echo "::error title=STORY-087 AC10::README.txt does not explain corrections.json"; exit 1; fi
  unzip -p "${tmp}/export.zip" corrections.json > "${tmp}/corrections.json"
  node "$(dirname "${BASH_SOURCE[0]}")/assert-export-corrections.mjs" "$1" "${tmp}/corrections.json"
fi
echo "STORY-087 AC3: saved ${found} (${size} bytes)"
clean
