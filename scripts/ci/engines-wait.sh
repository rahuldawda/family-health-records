# Sourced by scripts/ci/run-engines-selftest.sh: waits for the self-test over adb alone, so that nothing depends on the Maestro driver while the test stresses memory (the driver
# died twice at stage "memory": jobs 158359465552 and 158901862606; docs/CI.md). Needs a root adbd (the report is in the app's private folder) and node.

# engines_wait <app id> <limit s> [<poll s>]. 0: the finished report is there and the app is alive. 1: the app is gone, or no finished report within the limit.
# An adb call that answers nothing proves neither: it is polled again until the limit.
engines_wait() {
  local app="$1" limit="$2" poll="${3:-5}" start=${SECONDS} pid report last=""
  local here; here="$(dirname "${BASH_SOURCE[0]}")"
  while :; do
    pid="$(timeout 30 adb shell "pidof ${app} || echo gone" 2> /dev/null | tr -d '\r' || true)"
    if [ "${pid}" = "gone" ]; then echo "::error title=Engine self-test::the app process is gone (last read of the report: ${last:0:200})"; return 1; fi
    report="$(timeout 30 adb shell cat "/data/data/${app}/files/engines-report.json" 2> /dev/null || true)"
    [ -z "${report}" ] || last="${report}"
    if [ -n "${pid}" ] && printf '%s' "${report}" | node "${here}/engines-report-finished.mjs"; then echo "the self-test finished, $((SECONDS - start)) s after the link was opened"; return 0; fi
    if [ $((SECONDS - start)) -ge "${limit}" ]; then echo "::error title=Engine self-test::no finished report within ${limit} s (last read: ${last:0:200})"; return 1; fi
    sleep "${poll}"
  done
}
