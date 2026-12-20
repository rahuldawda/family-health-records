#!/usr/bin/env bash
# `supabase start` with diagnostics and ONE bounded retry, only for the exact host-port bind error:
#   failed to bind host port 0.0.0.0:<port>/tcp: address already in use
# (run 50584763651). Any other failure, and a second bind failure, fails the job. usage: start-supabase.sh <supabase start arguments>
# Before the first try it runs check-ports.sh, which also reserves our ports from the kernel's ephemeral range (the cause, see there).
set -uo pipefail
out="$(mktemp)"; trap 'rm -f "${out}"' EXIT

bash scripts/ci/check-ports.sh || exit 1

diagnostics() {
  echo "::group::diagnostics after a failed supabase start"
  echo "--- docker ps -a"; docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>&1 | head -n 40
  echo "--- ss -tanp, our ports (state, local, peer, process)"
  (sudo -n ss -tanp 2> /dev/null || ss -tanp 2> /dev/null) | grep -E ':(5432[0-9]|8083|54990|4173|19000|54399)\b' | head -n 40 || true
  echo "--- ip_local_port_range / reserved: $(cat /proc/sys/net/ipv4/ip_local_port_range 2> /dev/null) / $(cat /proc/sys/net/ipv4/ip_local_reserved_ports 2> /dev/null)"
  echo "::endgroup::"
}

supabase start "$@" 2>&1 | tee "${out}"
rc="${PIPESTATUS[0]}"
[ "${rc}" -eq 0 ] && exit 0

diagnostics
if grep -qE 'failed to bind host port [^ ]+: address already in use' "${out}"; then
  echo "::warning title=Port bind failed in supabase start::retrying once after stopping the half-started stack"
  supabase stop --no-backup --workdir backend || true
  docker ps -aq --filter 'name=^supabase_' | xargs -r docker rm -f > /dev/null 2>&1 || true
  bash scripts/ci/check-ports.sh || exit 1
  supabase start "$@"
  exit "$?"
fi
exit "${rc}"
