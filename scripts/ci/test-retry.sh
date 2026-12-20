#!/usr/bin/env bash
# Self-test of scripts/ci/retry.sh. Run: bash scripts/ci/test-retry.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "${tmp}"' EXIT
export FHR_LEDGER_FILE="${tmp}/ledger.jsonl" RETRY_DELAY=0
cat > "${tmp}/flaky.sh" <<'FAKE'
#!/usr/bin/env bash
# $1: message printed on a failing call, $2: how many calls fail before one passes (default: all)
n="$(cat "${FAKE_DIR}/n" 2> /dev/null || echo 0)"; n=$((n + 1)); echo "${n}" > "${FAKE_DIR}/n"
if [ "${n}" -le "${2:-99}" ]; then echo "$1"; exit 7; fi
echo "fine"; exit 0
FAKE
chmod +x "${tmp}/flaky.sh"; export FAKE_DIR="${tmp}"
fail=0
check() { # name message failing_calls expected_exit expected_calls [class]
  rm -f "${tmp}/n"
  bash "${here}/retry.sh" --label "$1" --class "${6:-network}" -- "${tmp}/flaky.sh" "$2" "$3" > "${tmp}/out" 2>&1; rc=$?
  grep '^::warning' "${tmp}/out" >> "${tmp}/out-annotation" || true
  calls="$(cat "${tmp}/n" 2> /dev/null || echo 0)"
  if [ "${rc}" = "$4" ] && [ "${calls}" = "$5" ]; then echo "ok   $1"; else echo "FAIL $1: exit ${rc} (want $4), calls ${calls} (want $5)"; fail=1; fi
}
check "passes first time: no retry" "x" 0 0 1
check "transient reset, then ok: one retry" "curl: (56) Recv failure: Connection reset by peer" 1 0 2
check "503 from a server, then ok" "The requested URL returned error: 503" 1 0 2
check "pnpm fetch failure, then ok" "ERR_PNPM_FETCH_502 GET https://registry" 1 0 2
check "transient twice: only ONE retry, the second failure is returned" "ETIMEDOUT" 2 7 2
check "a test assertion is never retried" "AssertionError: expected 3 to equal 4" 1 7 1
check "a plain failure is never retried" "npm ERR! missing script" 1 7 1
check "apt 403 on a third-party source, then ok: one retry" "E: Failed to fetch https://packages.microsoft.com/ubuntu/26.04/prod/dists/resolute/InRelease  403  Forbidden [IP: 1.2.3.4 443]" 1 0 2
check "apt no longer signed, then ok: one retry" "E: The repository 'https://example.invalid/x resolute InRelease' is no longer signed." 1 0 2
check "404 is not transient" "The requested URL returned error: 404" 1 7 1
check "registry class: data limit, then ok" "error from registry: Data limit exceeded" 1 0 2 registry
check "registry class ignores a network-only message" "ETIMEDOUT" 1 7 1 registry
check "a URL in the match is not copied" "Failed to fetch https://example.invalid/a/b?token=SECRETVALUE Bad Gateway" 1 0 2
if grep -q "SECRETVALUE\|example.invalid" "${FHR_LEDGER_FILE}" "${tmp}/out-annotation" 2> /dev/null; then echo "FAIL the ledger or the annotation holds the URL"; fail=1; else echo "ok   the ledger and the annotation hold no URL"; fi
[ -n "${DUMP:-}" ] && cat "${FHR_LEDGER_FILE}"
n="$(wc -l < "${FHR_LEDGER_FILE}" 2> /dev/null || echo 0)"
if [ "${n}" = "8" ]; then echo "ok   ledger has one line per retry that happened (${n})"; else echo "FAIL ledger lines ${n}, want 8"; fail=1; fi
bash "${here}/retry.sh" --label x > /dev/null 2>&1; [ "$?" = 2 ] && echo "ok   usage error exits 2" || { echo "FAIL usage"; fail=1; }
[ "${fail}" = 0 ] && echo "retry.sh: all cases pass"
exit "${fail}"
