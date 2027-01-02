#!/system/bin/sh
# STORY-126: runs ON THE EMULATOR as root, beside the engine self-test (scripts/ci/run-engines-selftest.sh starts it). The app cannot see the process of its isolated service, so this looks at it from outside.
# While the self-test is at a stage `pictures ...` it writes one line a look:   <stage>|<uptime in s>|<engine-* files in the cache folder>|<user> <pid> <peak memory in KiB> <name>;<user> ...
# for every process whose name holds the app's id. Names, process ids and numbers only. scripts/ci/picture-processes.mjs reads the lines. A look during which the stage changed is not written.
# Usage: sh watch-picture-process.sh <app id> [<the app's folder, for the test>]
APP="$1"
DATA="${2:-/data/data/${APP}}"
stage() { head -c 200 "${DATA}/files/engines-report.json" 2> /dev/null | sed -n 's/^{"stage":"\([a-z ]*\)".*/\1/p'; }
SECONDS=0
while [ "${SECONDS}" -lt 1200 ]; do
  at="$(stage)"
  case "${at}" in
    pictures*) ;;
    *) sleep 1; continue ;;
  esac
  read -r up rest < /proc/uptime
  files=0
  for f in "${DATA}"/cache/engine-*; do [ -e "${f}" ] && files=$((files + 1)); done
  seen="$(ps -A -o USER,PID,NAME | while read -r user pid name; do
    case "${name}" in
      *"${APP}"*)
        peak=0
        while read -r key value rest; do [ "${key}" = "VmHWM:" ] && { peak="${value}"; break; }; done 2> /dev/null < "/proc/${pid}/status"
        printf '%s %s %s %s;' "${user}" "${pid}" "${peak}" "${name}" ;;
    esac
  done)"
  [ "$(stage)" = "${at}" ] && echo "${at}|${up}|${files}|${seen}"
  sleep 0.05
done
