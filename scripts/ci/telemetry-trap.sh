#!/usr/bin/env bash
# CI-only proof that the Supabase CLI sends no usage data. Usage: telemetry-trap.sh start | check. Needs RUNNER_TEMP and passwordless sudo
# (GitHub-hosted Ubuntu runners have it). See scripts/ci/telemetry-trap.mjs and docs/CI.md ("CLI telemetry").
set -euo pipefail
: "${RUNNER_TEMP:?}"
count_file="${RUNNER_TEMP}/telemetry-trap.count"
case "${1:?usage: telemetry-trap.sh start|check}" in
  start)
    hosts="$(node --input-type=module -e "import { HOSTS } from './scripts/ci/telemetry-trap.mjs'; console.log(HOSTS.join(' '))")"
    for h in ${hosts}; do printf '127.0.0.1 %s\n::1 %s\n' "${h}" "${h}"; done | sudo tee -a /etc/hosts > /dev/null
    : > "${count_file}"
    sudo nohup "$(command -v node)" scripts/ci/telemetry-trap.mjs listen "${count_file}" > "${RUNNER_TEMP}/telemetry-trap.log" 2>&1 &
    for _ in $(seq 1 20); do grep -q listening "${RUNNER_TEMP}/telemetry-trap.log" 2> /dev/null && { cat "${RUNNER_TEMP}/telemetry-trap.log"; exit 0; }; sleep 0.5; done
    echo "::error title=Telemetry trap did not start::$(cat "${RUNNER_TEMP}/telemetry-trap.log" 2> /dev/null || true)"
    exit 1
    ;;
  check)
    n="$(grep -c connection "${count_file}" 2> /dev/null || true)"
    n="${n:-0}"
    if [ "${n}" != "0" ]; then
      echo "::error title=The Supabase CLI tried to send usage data::${n} connection attempt(s) to a PostHog host while DO_NOT_TRACK=1 and SUPABASE_TELEMETRY_DISABLED=1 were set."
      exit 1
    fi
    echo "telemetry trap: 0 connection attempts to PostHog hosts"
    ;;
  *) echo "usage: telemetry-trap.sh start|check" >&2; exit 2 ;;
esac
