#!/usr/bin/env bash
# Makes apt on a CI runner fail fast and retry instead of hanging on a stalled mirror (docs/CI.md, "Playwright system libraries and apt stalls").
# Writes /etc/apt/apt.conf.d/80fhr-network:
#   Acquire::Retries  "3"  apt retries a failed download up to 3 times (apt.conf(5), Acquire group, "Retries")
#   Acquire::http::Timeout / Acquire::https::Timeout  "20"  seconds without data before the connection counts as failed (apt.conf(5): "timeout sets the timeout timer
#                          used by the method; this value applies to the connection as well as the data timeout")
# Source: https://manpages.ubuntu.com/manpages/noble/man5/apt.conf.5.html (read 22 Dec 2026; the runner is Ubuntu 26.04, whose manual page was not checked).
# Job 157358420458: `playwright install-deps` sat 3 minutes on one package from azure.archive.ubuntu.com until the step timed out, though the same step takes
# about 30 s on a healthy run (140 MB in 4 s). Idempotent. Only acts on a CI runner (GITHUB_ACTIONS=true) unless APT_CONF_DIR is set (self-test). Never fails the job.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = "true" ] || [ -n "${APT_CONF_DIR:-}" ] || exit 0
dir="${APT_CONF_DIR:-/etc/apt/apt.conf.d}"
body='Acquire::Retries "3";
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";'
if [ -n "${APT_CONF_DIR:-}" ]; then
  printf '%s\n' "${body}" > "${dir}/80fhr-network"
else
  printf '%s\n' "${body}" | sudo tee "${dir}/80fhr-network" > /dev/null || { echo "apt-network-limits: could not write ${dir}/80fhr-network"; exit 0; }
fi
echo "apt-network-limits: wrote ${dir}/80fhr-network (3 retries, 20 s timeout)"
exit 0
