#!/usr/bin/env bash
# Self-test of node-image.sh and of `retry.sh --tries` with a fake docker. No network, no Docker.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT; fail=0
cat > "${d}/docker" << 'DOCKER'
#!/usr/bin/env bash
echo "$*" >> "${FAKE_DIR}/docker.log"
case "$1 $2" in
  "image inspect")
    case "$3" in
      fhr-node:*) [ -f "${FAKE_DIR}/tagged" ] ;;
      *) echo "node@${FAKE_DIGEST:-${3#*@}}" ;;
    esac ;;
  "pull "*)
    n=$(($(cat "${FAKE_DIR}/pulls" 2> /dev/null || echo 0) + 1)); echo "${n}" > "${FAKE_DIR}/pulls"
    if [ "${n}" -le "${FAKE_FAILS:-0}" ]; then echo 'failed to authorize: failed to fetch oauth token: unexpected status from POST request to https://auth.docker.io/token: 403 Forbidden' >&2; exit 1; fi ;;
  "tag "*) touch "${FAKE_DIR}/tagged" ;;
esac
DOCKER
chmod +x "${d}/docker"
run() { rm -f "${d}/pulls" "${d}/docker.log"; out="$(FAKE_DIR="${d}" FHR_PULL_DELAY=0 RUNNER_TEMP="${d}" PATH="${d}:${PATH}" bash "${here}/node-image.sh" 2> "${d}/err")"; rc=$?; pulls="$(cat "${d}/pulls" 2> /dev/null || echo 0)"; }
check() { [ "$2" = "$3" ] || { echo "FAIL ${name}: $1 is '$2', expected '$3'"; sed 's/^/  /' "${d}/err"; fail=1; }; }
want="fhr-node:$(grep -v '^#' "${here}/node-image.txt" | sed 's/.*sha256://' | cut -c1-12)"

name=cached; rm -f "${d}/tagged"; touch "${d}/tagged"; run; check exit "${rc}" 0; check stdout "${out}" "${want}"; check pulls "${pulls}" 0
name=not-cached; rm -f "${d}/tagged"; run; check exit "${rc}" 0; check stdout "${out}" "${want}"; check pulls "${pulls}" 1
name=hub-403-twice; rm -f "${d}/tagged"; FAKE_FAILS=2 run; check exit "${rc}" 0; check stdout "${out}" "${want}"; check pulls "${pulls}" 3
name=hub-down; rm -f "${d}/tagged"; FAKE_FAILS=9 run; check exit "${rc}" 1; check pulls "${pulls}" 4; check stdout "${out}" ""
name=wrong-digest; rm -f "${d}/tagged"; FAKE_DIGEST=sha256:0000 run; check exit "${rc}" 1; check tagged "$([ -f "${d}/tagged" ] && echo yes || echo no)" no
[ "${fail}" -eq 0 ] && echo "test-node-image: all cases passed"
exit "${fail}"
