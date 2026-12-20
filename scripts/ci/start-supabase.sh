#!/usr/bin/env bash
# `supabase start` with diagnostics and two kinds of bounded retry, each only for its exact error:
#   1. host port bind, ONE retry:  failed to bind host port 0.0.0.0:<port>/tcp: address already in use   (run 50584763651)
#   2. registry rate limit, up to TWO retries with backoff (default 60 s, then 180 s): `error from registry: Data limit exceeded` while pulling
#      from public.ecr.aws (run 50602616290: 8 jobs pulled the same images; the image cache, docs/CI.md, is the real fix, this is the safety net).
# Any other failure, and a failure after the retries, fails the job. usage: start-supabase.sh <supabase start arguments>
# Before the first try it runs check-ports.sh, which also reserves our ports from the kernel's ephemeral range (the cause, see there).
# Isolated local runs (scripts/ci/test-local.sh) set FHR_SUPABASE_WORKDIR and FHR_SUPABASE_PROJECT so the clean-up touches only their own stack.
# Test hooks (scripts/ci/test-start-supabase.sh): START_SUPABASE_BACKOFFS="1 1" sets the sleeps; START_SUPABASE_PORT_CHECK=true skips the port check.
set -uo pipefail
out="$(mktemp)"; trap 'rm -f "${out}"' EXIT
port_check="${START_SUPABASE_PORT_CHECK:-bash scripts/ci/check-ports.sh}"
read -r -a backoffs <<< "${START_SUPABASE_BACKOFFS:-60 180}"

${port_check} || exit 1

diagnostics() {
  echo "::group::diagnostics after a failed supabase start"
  echo "--- docker ps -a"; docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>&1 | head -n 40
  echo "--- ss -tanp, our ports (state, local, peer, process)"
  (sudo -n ss -tanp 2> /dev/null || ss -tanp 2> /dev/null) | grep -E ':(5432[0-9]|8083|54990|4173|19000|54399)\b' | head -n 40 || true
  echo "--- ip_local_port_range / reserved: $(cat /proc/sys/net/ipv4/ip_local_port_range 2> /dev/null) / $(cat /proc/sys/net/ipv4/ip_local_reserved_ports 2> /dev/null)"
  echo "::endgroup::"
}
clean_up() {
  supabase stop --no-backup --workdir "${FHR_SUPABASE_WORKDIR:-backend}" || true
  # Only this project's containers (supabase_<service>_<project id>): on a shared sandbox other agents' stacks are named supabase_* too.
  docker ps -aq --filter "name=^supabase_.*_${FHR_SUPABASE_PROJECT:-family-health-records}\$" | xargs -r docker rm -f > /dev/null 2>&1 || true
}

supabase start "$@" 2>&1 | tee "${out}"
rc="${PIPESTATUS[0]}"
[ "${rc}" -eq 0 ] && exit 0

diagnostics
# Registry limit: pulled layers stay in Docker, so each retry only fetches what is missing.
for wait in "${backoffs[@]}"; do
  grep -qE 'error from registry: Data limit exceeded' "${out}" || break
  echo "::warning title=Registry data limit in supabase start::retrying after ${wait} s"
  clean_up
  sleep "${wait}"
  supabase start "$@" 2>&1 | tee "${out}"
  rc="${PIPESTATUS[0]}"
  [ "${rc}" -eq 0 ] && exit 0
  diagnostics
done
if grep -qE 'failed to bind host port [^ ]+: address already in use' "${out}"; then
  echo "::warning title=Port bind failed in supabase start::retrying once after stopping the half-started stack"
  clean_up
  ${port_check} || exit 1
  supabase start "$@"
  exit "$?"
fi
exit "${rc}"
