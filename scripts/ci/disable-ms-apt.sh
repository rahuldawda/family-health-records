#!/usr/bin/env bash
# Disables the Microsoft apt source (packages.microsoft.com) that GitHub-hosted Ubuntu runner images preinstall (docs/CI.md, "Microsoft apt source").
# Nothing here needs it, and on ubuntu-26.04 it answers 403 / "no longer signed", which makes every `apt-get update` exit 100 (PR #28, web-e2e shard 5).
# Idempotent. Only acts on a CI runner (GITHUB_ACTIONS=true), so a developer machine is never touched. Never fails the job.
# The file name is not assumed: any file under /etc/apt/sources.list.d/ that mentions packages.microsoft.com is removed (.list and .sources alike).
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = "true" ] || exit 0
dir="${APT_SOURCES_DIR:-/etc/apt/sources.list.d}"
[ -d "${dir}" ] || exit 0
files="$(grep -rlF 'packages.microsoft.com' "${dir}" 2> /dev/null || true)"
[ -n "${files}" ] || { echo "disable-ms-apt: no Microsoft apt source present"; exit 0; }
while IFS= read -r f; do
  echo "disable-ms-apt: removing ${f}"
  if [ "${APT_SOURCES_DIR:-}" ]; then rm -f -- "${f}"; else sudo rm -f -- "${f}"; fi
done <<< "${files}"
exit 0
