#!/usr/bin/env bash
# Checks that every TCP port the CI jobs bind is free before the local Supabase stack, the stand-in provider or the web preview start
# (run 50578273138 failed on fresh runners with "address already in use" on 54990, 54324 and the db job's backup step).
# For each taken port it prints the holder (process name and pid from `ss -ltnp`, nothing else), then:
#   - stops it only if it is ours: a container whose name starts with supabase_ or fhr-standin, or our stand-in provider process
#     (a node process whose command line names standin-oidc.ts): `docker rm -f` or kill;
#   - otherwise fails with an ::error naming the port and the process.
# Ports: Supabase CLI defaults from backend/supabase/config.toml (api 54321, db 54322, studio 54323, inbucket 54324, shadow db 54320,
# pooler 54329, analytics 54327, inspector 8083), 54325 and 54326 (inbucket's commented smtp and pop3 ports), the stand-in 54990 and
# the web preview 4173, and the backup test's MinIO 19000 and restore database 54399 (ops/test/run-local-pipeline.sh). Keep this list in step with config.toml.
# usage: check-ports.sh [port...]   (no argument: the list above)
set -euo pipefail

PORTS=(54320 54321 54322 54323 54324 54325 54326 54327 54329 8083 54990 4173 19000 54399)
if [ "$#" -gt 0 ]; then PORTS=("$@"); fi

if ! command -v ss > /dev/null 2>&1; then
  echo "::error title=ss not found::scripts/ci/check-ports.sh needs ss (iproute2) to see who holds a port"
  exit 1
fi

ss_listeners() { # $1 port: the ss lines (with process info) listening on it
  (sudo -n ss -H -ltnp "sport = :$1" 2> /dev/null || ss -H -ltnp "sport = :$1" 2> /dev/null) || true
}

our_container_ids() { # $1 port: ids of containers publishing it, only if every one of them is ours (prints nothing otherwise)
  local lines ids="" id name
  lines="$(docker ps --filter "publish=$1" --format '{{.ID}} {{.Names}}' 2> /dev/null || true)"
  [ -n "${lines}" ] || return 0
  while read -r id name; do
    case "${name}" in supabase_* | fhr-standin*) ids="${ids} ${id}" ;; *) return 0 ;; esac
  done <<< "${lines}"
  echo "${ids}"
}

failed=0
for port in "${PORTS[@]}"; do
  holder="$(ss_listeners "${port}")"
  if [ -z "${holder}" ]; then continue; fi
  desc="$(grep -oE 'users:\(\(.*\)\)' <<< "${holder}" | head -n 1 || true)"
  echo "port ${port} is taken: ${desc:-process not visible}"

  stopped=0
  ids="$(our_container_ids "${port}")"
  if [ -n "${ids}" ]; then
    echo "  held by our leftover container(s):${ids}; removing"
    # shellcheck disable=SC2086
    docker rm -f ${ids} > /dev/null 2>&1 || true
    stopped=1
  else
    pids="$(grep -oE 'pid=[0-9]+' <<< "${holder}" | cut -d= -f2 | sort -u || true)"
    for pid in ${pids}; do
      if { tr '\0' ' ' < "/proc/${pid}/cmdline"; } 2> /dev/null | grep -q 'standin-oidc.ts'; then
        echo "  held by a leftover stand-in provider process (pid ${pid}); killing"
        kill "${pid}" 2> /dev/null || sudo -n kill "${pid}" 2> /dev/null || true
        stopped=1
      fi
    done
  fi

  sleep 1
  if [ -n "$(ss_listeners "${port}")" ]; then
    echo "::error title=Port ${port} is in use::${desc:-an unknown process} holds TCP port ${port} and it is not one of ours (a supabase_* container or our stand-in provider), or it would not stop."
    failed=1
  elif [ "${stopped}" = "1" ]; then
    echo "  port ${port} is free now"
  fi
done
if [ "${failed}" = "0" ]; then echo "all ${#PORTS[@]} ports are free"; fi
exit "${failed}"
