#!/usr/bin/env bash
# Takes apt off the hot path of the web-e2e job (docs/CI.md, "Playwright system libraries from a .deb cache"). `playwright install-deps` fetches about 187 packages
# (140 MB) from the Ubuntu mirror on every run, and on 22 Dec 2026 the mirror stalled or crawled twice (jobs 157358420458 and 157537057807, 8 and 10 min).
#   apt-deb-cache.sh prepare   point apt's package archive at $FHR_DEB_DIR (default ~/fhr-apt-debs) and keep what it downloads there
#   apt-deb-cache.sh install   install the cached .deb files with dpkg, no network; exit 1 when there are none or dpkg fails (the caller then falls back to apt)
#   apt-deb-cache.sh finalize  make the directory readable for actions/cache; exit 1 when it holds no .deb files (nothing worth saving)
# The cache key (ci.yml) holds the runner image version and the Playwright version, so the files always match the image they were downloaded on.
# Only acts on a CI runner (GITHUB_ACTIONS=true) unless FHR_DEB_TEST_NO_SUDO=1 (self-test). Never prints anything secret.
set -uo pipefail
dir="${FHR_DEB_DIR:-${HOME}/fhr-apt-debs}"
conf="${FHR_APT_CONF_FILE:-/etc/apt/apt.conf.d/81fhr-archives}"
run() { if [ "${FHR_DEB_TEST_NO_SUDO:-}" = "1" ]; then "$@"; else sudo -n "$@"; fi; }
case "${1:-}" in
  prepare)
    [ "${GITHUB_ACTIONS:-}" = "true" ] || [ "${FHR_DEB_TEST_NO_SUDO:-}" = "1" ] || { echo "apt-deb-cache: not a CI runner, nothing done"; exit 0; }
    mkdir -p "${dir}/partial"
    printf 'Dir::Cache::archives "%s/";\nAPT::Keep-Downloaded-Packages "true";\n' "${dir}" | run tee "${conf}" > /dev/null || { echo "apt-deb-cache: could not write ${conf}"; exit 1; }
    echo "apt-deb-cache: apt archives go to ${dir}"
    ;;
  install)
    n="$(find "${dir}" -maxdepth 1 -name '*.deb' 2> /dev/null | wc -l)"
    [ "${n}" -gt 0 ] || { echo "apt-deb-cache: no cached .deb files"; exit 1; }
    echo "apt-deb-cache: installing ${n} cached packages with dpkg (no network)"
    if run timeout --kill-after=10 240 dpkg -i --force-confold "${dir}"/*.deb; then echo "apt-deb-cache: installed"; else echo "::warning title=Cached .deb install failed::falling back to apt"; run dpkg --configure -a || true; exit 1; fi
    ;;
  finalize)
    run rm -rf "${dir}/lock" "${dir}/partial" 2> /dev/null || true
    run chmod -R a+rX "${dir}" 2> /dev/null || true
    n="$(find "${dir}" -maxdepth 1 -name '*.deb' 2> /dev/null | wc -l)"
    echo "apt-deb-cache: ${n} .deb files, $(du -sh "${dir}" 2> /dev/null | cut -f1)"
    [ "${n}" -gt 0 ]
    ;;
  *) echo "usage: apt-deb-cache.sh prepare|install|finalize" >&2; exit 2 ;;
esac
