#!/usr/bin/env bash
# 16 KB page-size check for native libraries (ADR-002 item 4), the part zipalign cannot see:
# every PT_LOAD segment of every 64-bit lib/<abi>/*.so in the APK must be aligned to at least 16 KB
# (0x4000). A library linked for 4 KB pages passes `zipalign -c -P 16` but fails to load on a 16 KB
# device. lib/armeabi-v7a is counted but not judged: the rule is for 64-bit devices and names arm64-v8a and
# x86_64 (https://developer.android.com/guide/practices/page-sizes, read 1 Jan 2027). Any other folder is judged.
# Same property Google's check_elf_alignment.sh tests; uses binutils `readelf`,
# which reads ELF files of any architecture.
#
# Usage: check-elf-alignment.sh <apk>             check every .so in the APK
#        check-elf-alignment.sh --self-test        build a 4 KB and a 16 KB .so and prove the check
#                                                   fails and passes on them (needs gcc)
set -euo pipefail

min_align=$((0x4000))

check_so() { # prints "ok" or "BAD <align>" for one ELF file
  local so="$1" worst=""
  while read -r align; do
    [ -z "$align" ] && continue
    if [ $((align)) -lt "$min_align" ]; then worst="$align"; fi
  done < <(readelf -lW "$so" | awk '$1 == "LOAD" { print $NF }')
  if [ -n "$worst" ]; then echo "BAD $worst"; else echo "ok"; fi
}

if [ "${1:-}" = "--self-test" ]; then
  work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
  printf 'int fhr_probe(void) { return 1; }\n' > "$work/probe.c"
  gcc -shared -fPIC -Wl,-z,max-page-size=4096 -o "$work/p4k.so" "$work/probe.c"
  gcc -shared -fPIC -Wl,-z,max-page-size=16384 -o "$work/p16k.so" "$work/probe.c"
  r4="$(check_so "$work/p4k.so")"; r16="$(check_so "$work/p16k.so")"
  echo "self-test: 4 KB library -> ${r4}; 16 KB library -> ${r16}"
  [[ "$r4" == BAD* && "$r16" == ok ]] || { echo "self-test FAILED: the check cannot tell 4 KB from 16 KB"; exit 1; }
  # Which folders are judged: 4 KB is fine in armeabi-v7a only, and an APK without a 64-bit library fails.
  apk_of() { # <name> then pairs of <abi> <library>
    local name="$1" dir="$work/$1"; shift
    while [ $# -gt 0 ]; do mkdir -p "$dir/lib/$1"; cp "$2" "$dir/lib/$1/libprobe.so"; shift 2; done
    (cd "$dir" && zip -q -r "$work/$name.apk" lib)
  }
  apk_of good armeabi-v7a "$work/p4k.so" arm64-v8a "$work/p16k.so" x86_64 "$work/p16k.so"
  apk_of arm64 armeabi-v7a "$work/p4k.so" arm64-v8a "$work/p4k.so"
  apk_of x86 arm64-v8a "$work/p16k.so" x86_64 "$work/p4k.so"
  apk_of other arm64-v8a "$work/p16k.so" riscv64 "$work/p4k.so"
  apk_of only32 armeabi-v7a "$work/p4k.so"
  bash "$0" "$work/good.apk" > /dev/null || { echo "self-test FAILED: a good APK is refused"; exit 1; }
  for name in arm64 x86 other only32; do
    if bash "$0" "$work/$name.apk" > /dev/null; then echo "self-test FAILED: the APK '$name' must be refused"; exit 1; fi
  done
  echo "self-test ok"
  exit 0
fi

apk="${1:?usage: check-elf-alignment.sh <apk> | --self-test}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
unzip -q "$apk" 'lib/*' -d "$work" 2> /dev/null || true
mapfile -t libs < <(find "$work/lib" -name '*.so' -type f 2> /dev/null | sort)
if [ "${#libs[@]}" -eq 0 ]; then echo "no native libraries found in the APK"; exit 1; fi
bad=0; judged=0; skipped=0
for so in "${libs[@]}"; do
  case "${so#"$work"/}" in lib/armeabi-v7a/*) skipped=$((skipped + 1)); continue;; esac
  judged=$((judged + 1))
  r="$(check_so "$so")"
  if [ "$r" != ok ]; then echo "not 16 KB aligned: ${so#"$work"/} (${r#BAD })"; bad=$((bad + 1)); fi
done
echo "checked ${judged} native libraries; ${bad} not 16 KB aligned (${skipped} 32-bit ARM libraries not judged)"
if [ "$judged" -eq 0 ]; then echo "no 64-bit native libraries found in the APK"; exit 1; fi
[ "$bad" -eq 0 ]
