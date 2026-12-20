#!/usr/bin/env bash
# Self-test of the retries in start-supabase.sh with a fake `supabase` and `docker` on PATH. Run: bash scripts/ci/test-start-supabase.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "${here}/../.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "${tmp}"' EXIT
mkdir -p "${tmp}/bin"
cat > "${tmp}/bin/supabase" <<'FAKE'
#!/usr/bin/env bash
# $FAKE_PLAN: space-separated outcomes per `start` call: ok | limit | bind | other. stop does nothing.
[ "$1" = "stop" ] && exit 0
n="$(cat "${FAKE_DIR}/n" 2> /dev/null || echo 0)"; n=$((n + 1)); echo "${n}" > "${FAKE_DIR}/n"
read -r -a plan <<< "${FAKE_PLAN}"
case "${plan[$((n - 1))]:-ok}" in
  ok) echo started; exit 0 ;;
  limit) echo "Error response from daemon: error from registry: Data limit exceeded"; exit 1 ;;
  bind) echo "failed to bind host port 0.0.0.0:54322/tcp: address already in use"; exit 1 ;;
  *) echo "something else broke"; exit 1 ;;
esac
FAKE
printf '#!/usr/bin/env bash\nexit 0\n' > "${tmp}/bin/docker"
chmod +x "${tmp}/bin/supabase" "${tmp}/bin/docker"
fail=0
check() { # name plan expected_exit expected_calls
  rm -f "${tmp}/n"
  (cd "${root}" && PATH="${tmp}/bin:${PATH}" FAKE_DIR="${tmp}" FAKE_PLAN="$2" START_SUPABASE_BACKOFFS="0 0" START_SUPABASE_PORT_CHECK=true bash scripts/ci/start-supabase.sh --workdir backend > /dev/null 2>&1)
  rc=$?; calls="$(cat "${tmp}/n" 2> /dev/null || echo 0)"
  if [ "${rc}" = "$3" ] && [ "${calls}" = "$4" ]; then echo "ok   $1"; else echo "FAIL $1: exit ${rc} (want $3), start calls ${calls} (want $4)"; fail=1; fi
}
check "success first time" "ok" 0 1
check "registry limit once, then ok" "limit ok" 0 2
check "registry limit twice, then ok" "limit limit ok" 0 3
check "registry limit three times: two retries only, then fail" "limit limit limit ok" 1 3
check "other error: no retry" "other ok" 1 1
check "bind error: one retry" "bind ok" 0 2
check "bind error twice: fails" "bind bind ok" 1 2
[ "${fail}" = 0 ] && echo "start-supabase retries: all cases pass"
exit "${fail}"
