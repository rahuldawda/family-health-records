#!/usr/bin/env bash
# 16 KB page-size check for native libraries (ADR-002 item 4), the part zipalign cannot see:
# every PT_LOAD segment of every lib/<abi>/*.so in the APK must be aligned to at least 16 KB
# (0x4000). A library linked for 4 KB pages passes `zipalign -c -P 16` but fails to load on a
# 16 KB device. Same property Google's check_elf_alignment.sh tests; uses binutils `readelf`,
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
  echo "self-test ok"
  exit 0
fi

apk="${1:?usage: check-elf-alignment.sh <apk> | --self-test}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
unzip -q "$apk" 'lib/*' -d "$work" 2> /dev/null || true
mapfile -t libs < <(find "$work/lib" -name '*.so' -type f 2> /dev/null | sort)
if [ "${#libs[@]}" -eq 0 ]; then echo "no native libraries found in the APK"; exit 1; fi
bad=0
for so in "${libs[@]}"; do
  r="$(check_so "$so")"
  if [ "$r" != ok ]; then echo "not 16 KB aligned: ${so#"$work"/} (${r#BAD })"; bad=$((bad + 1)); fi
done
echo "checked ${#libs[@]} native libraries; ${bad} not 16 KB aligned"
[ "$bad" -eq 0 ]
