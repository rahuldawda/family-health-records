#!/usr/bin/env bash
# Checks that every TCP port the CI jobs bind is free before the local Supabase stack, the stand-in provider or the web preview start
# (run 50578273138 failed on fresh runners with "address already in use" on 54990, 54324 and the db job's backup step).
# For each taken port it prints the holder (process name and pid from `ss -ltnp`, nothing else), then:
#   - stops it only if it is ours: a container whose name starts with supabase_, fhr-standin or fhr-minio, or our stand-in provider process
#     (a node process whose command line names standin-oidc.ts): `docker rm -f` or kill;
#   - otherwise fails with an ::error naming the port and the process.
# Ports: Supabase CLI defaults from backend/supabase/config.toml (api 54321, db 54322, studio 54323, inbucket 54324, shadow db 54320,
# pooler 54329, analytics 54327, inspector 8083), 54325 and 54326 (inbucket's commented smtp and pop3 ports), the stand-in 54990, the S3 stand-in 54991 (scripts/ci/minio.sh), the update-check mock 54992 (e2e/support/update-mock.ts) and
# the web preview 4173, and the backup test's MinIO 19000 and restore database 54399 (ops/test/run-local-pipeline.sh). Keep this list in step with config.toml.
# usage: check-ports.sh [port...]   (no argument: the list above)
set -euo pipefail

PORTS=(54320 54321 54322 54323 54324 54325 54326 54327 54329 8083 54990 54991 54992 4173 19000 54399)
if [ "$#" -gt 0 ]; then PORTS=("$@"); fi

if ! command -v ss > /dev/null 2>&1; then
  echo "::error title=ss not found::scripts/ci/check-ports.sh needs ss (iproute2) to see who holds a port"
  exit 1
fi

# Why a free port can still fail to bind a minute later (run 50584763651: 54322 at 05:14:36, 11 s after "Starting database", with this check
# green at 05:13:40; run 50578273138: 54324 and 54990): Linux hands out outgoing-connection source ports from 32768 to 60999 (default
# net.ipv4.ip_local_port_range), and every port above lies inside that range. While the stack's images are pulled and its containers
# start, a connection to a registry or a container can be given 54322, and bind() then fails with "address already in use" for as long
# as that connection lives. A listening-socket check cannot see it. The fix is to reserve our ports so the kernel never picks them as
# source ports (explicit bind() still works). Needs root; on the runner `sudo -n` works. Not fatal if it does not.
reserve_ports() {
  local list
  # Writing the sysctl replaces the whole list, so use the one the jobs set at their first step (ci.yml FHR_RESERVED_PORTS), which is a superset of PORTS.
  list="${FHR_RESERVED_PORTS:-$(printf '%s,' "${PORTS[@]}")}"; list="${list%,}"
  if sudo -n sysctl -w "net.ipv4.ip_local_reserved_ports=${list}" > /dev/null 2>&1 \
    || sysctl -w "net.ipv4.ip_local_reserved_ports=${list}" > /dev/null 2>&1; then
    echo "reserved ${#PORTS[@]} ports from the ephemeral range: $(cat /proc/sys/net/ipv4/ip_local_reserved_ports 2> /dev/null || echo unknown)"
  else
    echo "::warning title=Ports not reserved::could not set net.ipv4.ip_local_reserved_ports (no root?); a connection may still take one of our ports as its source port"
  fi
}

# Established or half-open connections that use one of our ports as their LOCAL port (not listeners, not TIME-WAIT): they block bind().
# They end by themselves, so wait for them (at most 60 s) and then fail with the owner shown.
busy_connections() { # $1 port
  (sudo -n ss -H -tanp "sport = :$1" 2> /dev/null || ss -H -tanp "sport = :$1" 2> /dev/null) | grep -v -E '^(LISTEN|TIME-WAIT)' || true
}

ss_listeners() { # $1 port: the ss lines (with process info) listening on it
  (sudo -n ss -H -ltnp "sport = :$1" 2> /dev/null || ss -H -ltnp "sport = :$1" 2> /dev/null) || true
}

our_container_ids() { # $1 port: ids of containers publishing it, only if every one of them is ours (prints nothing otherwise)
  local lines ids="" id name
  lines="$(docker ps --filter "publish=$1" --format '{{.ID}} {{.Names}}' 2> /dev/null || true)"
  [ -n "${lines}" ] || return 0
  while read -r id name; do
    case "${name}" in supabase_* | fhr-standin* | fhr-minio*) ids="${ids} ${id}" ;; *) return 0 ;; esac
  done <<< "${lines}"
  echo "${ids}"
}

reserve_ports
failed=0
for port in "${PORTS[@]}"; do
  holder="$(ss_listeners "${port}")"
  if [ -z "${holder}" ]; then
    conns="$(busy_connections "${port}")"
    if [ -n "${conns}" ]; then
      echo "port ${port} is in use as the local port of a connection (not a listener): $(head -n 1 <<< "${conns}" | tr -s ' ' | cut -d' ' -f1,3-5)"
      for _ in $(seq 1 30); do sleep 2; conns="$(busy_connections "${port}")"; [ -n "${conns}" ] || break; done
      if [ -n "${conns}" ] && grep -q -E 'Runner\.(Worker|Listener)|provisioner' <<< "${conns}"; then
        # A connection the runner itself opened before the reservation step (run 50624072894: Runner.Worker to GitHub on 54320). It never ends by itself, and an
        # outgoing socket blocks bind() on that port even with SO_REUSEADDR (tested). Destroy that one socket (`ss -K`, needs CONFIG_INET_DIAG_DESTROY and root);
        # the runner reconnects and, with the reservation in place, on another port. Not tested on a runner: if the kernel refuses, the error below stands.
        echo "  the holder is the runner's own connection; closing that socket"
        (sudo -n ss -K -H -tn "sport = :${port}" || ss -K -H -tn "sport = :${port}") > /dev/null 2>&1 || true
        sleep 3; conns="$(busy_connections "${port}")"
      fi
      if [ -n "${conns}" ]; then
        echo "::error title=Port ${port} is in use::a connection still uses TCP port ${port} as its local port after 60 s: $(head -n 1 <<< "${conns}" | tr -s ' ')"
        failed=1
      else
        echo "  port ${port} is free now"
      fi
    fi
    continue
  fi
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
