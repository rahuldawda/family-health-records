#!/usr/bin/env bash
# Self-test of scripts/ci/apt-deb-cache.sh (no sudo, no apt). Run: bash scripts/ci/test-apt-deb-cache.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; d="$(mktemp -d)"; trap 'rm -rf "${d}"' EXIT
export FHR_DEB_TEST_NO_SUDO=1 FHR_DEB_DIR="${d}/debs" FHR_APT_CONF_FILE="${d}/conf"
fail=0
ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; fail=1; }
bash "${here}/apt-deb-cache.sh" prepare > /dev/null && grep -q "Dir::Cache::archives \"${d}/debs/\"" "${d}/conf" && grep -q 'Keep-Downloaded-Packages "true"' "${d}/conf" && ok "prepare points apt at the directory and keeps downloads" || bad prepare
bash "${here}/apt-deb-cache.sh" install > /dev/null 2>&1 && bad "install with no files must fail" || ok "install with no files fails (caller falls back to apt)"
bash "${here}/apt-deb-cache.sh" finalize > /dev/null 2>&1 && bad "finalize with no files must fail" || ok "finalize with no files fails (nothing is saved)"
touch "${d}/debs/a.deb"; mkdir -p "${d}/debs/partial"; touch "${d}/debs/lock"
bash "${here}/apt-deb-cache.sh" finalize > /dev/null && [ ! -e "${d}/debs/lock" ] && [ ! -e "${d}/debs/partial" ] && ok "finalize with a file succeeds and removes lock and partial" || bad finalize
bash "${here}/apt-deb-cache.sh" bogus > /dev/null 2>&1; [ "$?" = 2 ] && ok "usage error exits 2" || bad usage
[ "${fail}" = 0 ] && echo "apt-deb-cache.sh: all cases pass"
exit "${fail}"
