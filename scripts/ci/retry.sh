#!/usr/bin/env bash
# One classified retry for an external dependency (docs/CI.md, "Retries"). Never for a test.
#   usage: retry.sh --label <name> [--class network|registry] [--delay <s>] [--attempt-timeout <s>] [--tries <n>] -- <command...>
# Runs the command. If it fails AND its output matches the class's transient-error patterns, waits --delay (default 15 s) and runs it ONCE
# more. Any other failure, and a failure of the second try, is returned as it is (same exit code). A retry that happens is counted:
#   - a workflow annotation  "::warning title=fhr-flake::label=<l> class=<c> ..."  (read by scripts/ci/flake-ledger.mjs)
#   - a line in $FHR_LEDGER_FILE (default $RUNNER_TEMP/fhr-flake.jsonl, else /tmp) with the label, class and a short sanitised form of the match
#     (no URL, no query string, at most 48 characters).
# --attempt-timeout <s>: each try runs under timeout(1) (SIGTERM, then SIGKILL after 10 s). A try that is killed for running out of time counts as a transient
# failure of class network (label and "attempt timeout" go to the annotation and the ledger), for a download that stalls on a mirror (job 157358420458: an apt
# fetch hung for 3 minutes and the whole step timed out at 8). Use it only where a healthy run is many times shorter than the limit.
# --tries <n> (default 2): up to n tries in all, the delay doubling before each further one (image pulls).
# Output is passed through unchanged. The patterns are about the network and the registries, not about what a tool is asked to do.
set -uo pipefail
label=""; class="network"; delay="${RETRY_DELAY:-15}"; attempt_timeout=""; tries=2
while [ "$#" -gt 0 ]; do
  case "$1" in
    --label) label="$2"; shift 2 ;;
    --class) class="$2"; shift 2 ;;
    --delay) delay="$2"; shift 2 ;;
    --attempt-timeout) attempt_timeout="$2"; shift 2 ;;
    --tries) tries="$2"; shift 2 ;;
    --) shift; break ;;
    *) echo "retry.sh: unknown option $1" >&2; exit 2 ;;
  esac
done
[ -n "${label}" ] && [ "$#" -gt 0 ] || { echo "usage: retry.sh --label <name> [--class network|registry] [--delay <s>] -- <command...>" >&2; exit 2; }
case "${class}" in
  # connection and DNS failures, timeouts, resets, 429 and 5xx from a server, an apt 403 / "no longer signed" (after disable-ms-apt.sh), truncated downloads (curl, apt, pnpm, gradle, sdkmanager, playwright)
  network) pattern='ECONNRESET|ETIMEDOUT|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|EPIPE|socket hang up|Connection (reset|timed out|refused)|Read timed out|Remote host terminated|Premature end of Content-Length|Temporary failure in name resolution|Could not resolve host|Could not (GET|HEAD) .*(Received status code (429|5[0-9][0-9])|timed out)|curl: \((6|7|18|28|35|52|55|56)\)|The requested URL returned error: (429|5[0-9][0-9])|ERR_PNPM_(FETCH_5[0-9][0-9]|FETCH_429|META_FETCH_FAIL)|HTTP/[0-9.]+ (429|50[0-9])|Hash Sum mismatch|Failed to fetch .* (Connection|Temporary|Bad Gateway|Service Unavailable)|Bad Gateway|Service Unavailable|Gateway Time-?out|unexpected EOF|Network is unreachable|TLS handshake timeout|download failed|Unable to download|Error reading Zip content|Failed to fetch [^ ]+ +403 +Forbidden|The repository .* is no longer signed' ;;
  registry) pattern='error from registry: Data limit exceeded|toomanyrequests|rate limit|429 Too Many Requests|TLS handshake timeout|unexpected EOF|connection reset by peer|failed to fetch (oauth|anonymous) token|received unexpected HTTP status: 5[0-9][0-9]' ;;
  *) echo "retry.sh: unknown class ${class}" >&2; exit 2 ;;
esac
case "${attempt_timeout}" in '' ) ;; *[!0-9]*|0) echo "retry.sh: --attempt-timeout needs a number of seconds" >&2; exit 2 ;; esac
cmd=("$@")
if [ -n "${attempt_timeout}" ]; then cmd=(timeout --kill-after=10 "${attempt_timeout}" "$@"); fi
case "${tries}" in '' | *[!0-9]* | 0 | 1) echo "retry.sh: --tries needs a number of 2 or more" >&2; exit 2 ;; esac
out="$(mktemp)"; trap 'rm -f "${out}"' EXIT
for ((attempt = 1; attempt < tries; attempt++)); do
  "${cmd[@]}" 2>&1 | tee "${out}"
  rc="${PIPESTATUS[0]}"
  [ "${rc}" -eq 0 ] && exit 0
  hit="$(grep -m1 -oE "${pattern}" "${out}" | head -n 1 || true)"
  if [ -z "${hit}" ] && [ -n "${attempt_timeout}" ] && { [ "${rc}" -eq 124 ] || [ "${rc}" -eq 137 ]; }; then hit="attempt timeout"; fi
  if [ -z "${hit}" ]; then
    echo "retry.sh: ${label} failed (exit ${rc}) and the output does not look like a transient ${class} error: no retry"
    exit "${rc}"
  fi
  # The annotation and the ledger are public: keep only a short sanitised form of the match (security review, infra-sandbox-mode.md).
  # URLs become <url>, query strings and anything else outside a small character set go, and the result is cut to 48 characters.
  hit="$(printf '%s' "${hit}" | sed -E 's#[A-Za-z][A-Za-z0-9+.-]*://[^ ]*#<url>#g; s#\?[^ ]*##g' | tr -cd 'A-Za-z0-9 _:().<>-' | cut -c1-48)"
  echo "::warning title=fhr-flake::label=${label} class=${class} matched=${hit} (exit ${rc}); $([ "${tries}" -eq 2 ] && echo "retrying once" || echo "retry ${attempt} of $((tries - 1))") after ${delay} s"
  ledger="${FHR_LEDGER_FILE:-${RUNNER_TEMP:-/tmp}/fhr-flake.jsonl}"
  printf '{"label":"%s","class":"%s","matched":"%s","exit":%s}\n' "${label}" "${class}" "${hit}" "${rc}" >> "${ledger}" 2> /dev/null || true
  # An apt 403 / "no longer signed" comes from a preinstalled third-party source (the Microsoft one): disable it, then the retry can pass.
  case "${hit}" in *403*|*"no longer signed"*) bash "$(dirname "${BASH_SOURCE[0]}")/disable-ms-apt.sh" || true ;; esac
  # A killed try can leave a root-owned apt-get running (timeout cannot signal a process sudo started): on a CI runner stop it and finish any half-done dpkg run
  # before the second try (job 157537057807: the first try was still crawling after 10 min).
  if [ "${hit}" = "attempt timeout" ] && [ "${GITHUB_ACTIONS:-}" = "true" ]; then
    sudo -n pkill -TERM -x apt-get 2> /dev/null || true
    sleep 3
    sudo -n dpkg --configure -a > /dev/null 2>&1 || true
  fi
  sleep "${delay}"
  delay=$((delay * 2))
done
"${cmd[@]}"
exit "$?"
