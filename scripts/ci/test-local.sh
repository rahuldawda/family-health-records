#!/usr/bin/env bash
# Local fast loop for the cloud sandbox (docs/CI.md, "Local fast loop"): `pnpm test:local <part>... [files] [flags]`.
# Runs the same commands CI runs, against a local Supabase stack, with the same functions env file, and prints one summary.
#
#   parts   unit            pnpm test (Turborepo), or vitest on the files you name
#           db              pgTAP: supabase test db
#           int             Edge Function and ops integration tests (*.int.test.ts); name files to run only those. Also starts the S3 stand-in
#                           (MinIO, scripts/ci/minio.sh) behind both storage providers, for the storage tests (STORY-063, STORY-099)
#           web             Playwright, Chromium only, against the E2E web build; name spec files, or use --grep
#           all             unit db int web
#   flags   --keep          leave the stand-in, the shim, the functions server and the preview server up for the next run (fast re-runs);
#                           a stack this run started also stays up
#           --no-build      reuse the E2E web build of the last run
#           --grep <text>   Playwright -g
#           --fresh-stack   stop THIS worktree's Supabase stack and start it again (use when its Auth was not started with the CI dummy Google settings); also empties its database volume
#           --down          stop everything this worktree's earlier runs left: stand-in, shim, functions, preview, MinIO and its own stack; nothing else; exit
#           --repeat-each N Playwright --repeat-each N (web part)
#           -- <args>       everything after `--` goes to Playwright unchanged (web part), for example: -- --repeat-each 5 --workers 1
#           --help
#   files   any path: *.int.test.ts under backend/supabase/functions/tests or ops/test selects `int`, e2e/web/**/*.spec.ts selects `web`,
#           other *.test.ts selects `unit`. A part given with files runs only those files.
#
# Isolation (docs/CI.md, "Local fast loop"): every worktree gets its own Supabase project id (family-health-records-l<hash of the worktree path>), its own block of
# 20 ports, state directory, lock, edge-runtime container, stand-in and preview server, so any number of worktrees run at once and no run stops, waits for or
# breaks another's. A run only ever stops what it started in its own project.
#
# Needs: Linux sandbox with Docker, the Supabase CLI (backend/supabase/node_modules/.bin/supabase or $FHR_SUPABASE_BIN), flock, curl, openssl.
# Android (no /dev/kvm), Firefox and WebKit (no download) stay CI-only.
# The sign-in stand-in and its trust shim only run when the sandbox checks of backend/supabase/scripts/ci-only/guard.sh pass (FHR_SANDBOX_E2E=1 is
# set here, CI and GITHUB_ACTIONS are never set). See docs/CI.md for what that proves.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT}"

pw_extra=(); parts=(); files=(); keep=false; build=true; fresh=false; down=false; grep_text=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    unit | db | int | web) parts+=("$1") ;;
    all) parts+=(unit db int web) ;;
    --keep) keep=true ;;
    --no-build) build=false ;;
    --fresh-stack) fresh=true ;;
    --down) down=true ;;
    --grep) grep_text="${2:?--grep needs text}"; shift ;;
    --repeat-each) pw_extra+=(--repeat-each "${2:?--repeat-each needs a number}"); shift ;;
    --) shift; pw_extra+=("$@"); break ;;
    --help | -h) sed -n '2,32p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "test:local: unknown flag $1 (see --help)" >&2; exit 2 ;;
    *) files+=("$1") ;;
  esac
  shift
done

# Files without a part pick their part.
declare -a f_unit=() f_int_backend=() f_int_ops=() f_web=()
for f in "${files[@]}"; do
  f="${f#./}"
  [ -e "${f}" ] || { echo "test:local: no such file: ${f}" >&2; exit 2; }
  case "${f}" in
    backend/supabase/functions/tests/*.int.test.ts) f_int_backend+=("${f}"); parts+=(int) ;;
    ops/test/*.int.test.ts) f_int_ops+=("${f}"); parts+=(int) ;;
    e2e/web/*.spec.ts) f_web+=("${f}"); parts+=(web) ;;
    *.test.ts | *.test.tsx | *.test.mjs) f_unit+=("${f}"); parts+=(unit) ;;
    *) echo "test:local: don't know which part runs ${f}" >&2; exit 2 ;;
  esac
done
if [ "${#parts[@]}" -eq 0 ] && [ "${down}" = false ]; then echo "test:local: name a part: unit, db, int, web or all (see --help)" >&2; exit 2; fi
# de-duplicate, keep the order unit db int web
want() { local p; for p in "${parts[@]}"; do [ "${p}" = "$1" ] && return 0; done; return 1; }

# ---------------------------------------------------------------- state, lock, tools
# One identity per worktree, from the path of this checkout: project id, state directory, port block, container names.
WT_HASH="$(printf '%s' "${ROOT}" | sha1sum | cut -c1-8)"
PROJECT="family-health-records-l${WT_HASH}"
PARENT="${TMPDIR:-/tmp}/fhr-local-$(id -u)"
export FHR_SANDBOX_TMP="${FHR_SANDBOX_TMP:-${PARENT}/${WT_HASH}}"
mkdir -p "${PARENT}/blocks" "${FHR_SANDBOX_TMP}/bin" "${FHR_SANDBOX_TMP}/logs"; chmod 700 "${PARENT}" "${FHR_SANDBOX_TMP}"
STATE="${FHR_SANDBOX_TMP}"
WORK="${STATE}/work"      # the Supabase workdir of this worktree: its own config.toml (project id, ports), the repo's migrations, functions, seed and tests linked in
UP="${STATE}/up.env"
say() { printf '[test:local %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { printf '[test:local] ERROR: %s\n' "$*" >&2; exit 1; }

command -v flock > /dev/null || die "flock is missing"
# The lock is fd 9. Every background process below is started with 9>&- so it does not inherit the lock: a --keep run must release it.
exec 9> "${STATE}/lock"
if ! flock -n 9; then
  say "another test:local run holds the stack ($(cat "${STATE}/lock.owner" 2> /dev/null || echo unknown)); waiting up to ${FHR_LOCK_WAIT:-900} s"
  flock -w "${FHR_LOCK_WAIT:-900}" 9 || die "gave up waiting for the other run; set FHR_LOCK_WAIT to wait longer"
fi
echo "pid $$ in ${ROOT} since $(date +%H:%M:%S)" > "${STATE}/lock.owner"

# The sandbox machine reboots now and then and dockerd does not start on boot. Sandbox only (this script never runs in CI): if Docker does not answer and no
# dockerd is running, start one in the background (one starter at a time, flock on fd 8), wait up to 30 s, and fail with a clear message if it still does not answer.
ensure_docker() {
  docker info > /dev/null 2>&1 && return 0
  command -v dockerd > /dev/null 2>&1 && [ "$(id -u)" = 0 ] || die "Docker does not answer and dockerd cannot be started here (needs root and dockerd on PATH); start Docker and run again"
  exec 8> "${PARENT}/dockerd.lock"; flock -w 60 8 || true
  if ! docker info > /dev/null 2>&1; then
    if pgrep -x dockerd > /dev/null 2>&1; then say "dockerd is running but not answering yet; waiting"
    else say "Docker was not running (the machine rebooted?): starting dockerd in the background, log ${STATE}/logs/dockerd.log"; nohup setsid dockerd > "${STATE}/logs/dockerd.log" 2>&1 8>&- 9>&- & fi
    for _ in $(seq 1 30); do docker info > /dev/null 2>&1 && break; sleep 1; done
  fi
  exec 8>&-
  docker info > /dev/null 2>&1 || { tail -n 5 "${STATE}/logs/dockerd.log" 2> /dev/null; die "Docker still does not answer 30 s after starting dockerd; see ${STATE}/logs/dockerd.log"; }
  say "Docker is up"
}
[ "${down}" = true ] || ensure_docker

SUPABASE_BIN="${FHR_SUPABASE_BIN:-}"
[ -n "${SUPABASE_BIN}" ] || SUPABASE_BIN="${ROOT}/backend/supabase/node_modules/.bin/supabase"
[ -x "${SUPABASE_BIN}" ] || SUPABASE_BIN="$(command -v supabase || true)"
[ -x "${SUPABASE_BIN}" ] || die "no Supabase CLI: run 'pnpm install --frozen-lockfile' (it is a dev dependency of @fhr/backend) or set FHR_SUPABASE_BIN"
printf '#!/usr/bin/env bash\nexec "%s" "$@"\n' "${SUPABASE_BIN}" > "${STATE}/bin/supabase"; chmod +x "${STATE}/bin/supabase"
export PATH="${STATE}/bin:${PATH}"
[ -d node_modules ] || die "node_modules is missing: run 'pnpm install --frozen-lockfile' first"

# Same dummy settings as ci.yml's env block: the local Auth reads both with env().
export GOOGLE_WEB_CLIENT_ID="fhr-standin-client" SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET="ci-dummy-not-a-secret"
export TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 SUPABASE_TELEMETRY_DISABLED=1
# The upload cap of the E2E stack (S5-A6; the production cap is provisional, TL-7), for the `web` part only: its functions, web build and specs read this one number.
# The `int` part sets none, as CI's functions job: the functions and the tests both read the S3 stand-in's own default (scripts/ci/minio.sh). Not exported here for that reason.
E2E_CAP="${E2E_MAX_UPLOAD_BYTES:-5000000}"
unset E2E_MAX_UPLOAD_BYTES
# The page-removal thresholds are not calibrated yet (all null: nothing is removed). The E2E build only gets provisional ones, so the removal specs have pages to remove; the production build never reads this.
E2E_REMOVAL_THRESHOLDS='{"blankInkMax":0.2,"blankTextItemsMax":20,"graphAreaMin":0.01,"graphTextItemsMax":100,"minSignals":2,"maxRemovedFraction":0.75,"removalRateTarget":0}'
unset CI GITHUB_ACTIONS     # never faked: the sandbox mode of guard.sh needs them unset
export FHR_SANDBOX_E2E=1
AUTH="supabase_auth_${PROJECT}"; NETWORK="supabase_network_${PROJECT}"; EDGE="supabase_edge_runtime_${PROJECT}"
export AUTH_CONTAINER="${AUTH}" NETWORK PROXY_CONTAINER="fhr-standin-tls-${WT_HASH}" FHR_SUPABASE_WORKDIR="${WORK}" FHR_SUPABASE_PROJECT="${PROJECT}"
GUARD_DIR="${ROOT}/backend/supabase/scripts/ci-only"

# ---------------------------------------------------------------- this worktree's block of 20 ports
# Block base B (20000 to 27980, below the kernel's ephemeral range 32768-60999, so no outgoing connection takes one): B shadow db, B+1 API, B+2 db, B+3 studio,
# B+4 inbucket, B+7 analytics, B+8 function inspector, B+9 pooler, B+10 stand-in provider, B+11 web preview, B+12 MinIO S3 stand-in. Chosen once (starting at a hash-derived slot, the
# first block whose 20 ports nobody listens on and nobody else claimed; a claim is a directory in ${PARENT}/blocks, made atomically) and kept in ports.env.
port_listening() { (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }
pick_block() {
  local seed=$((0x${WT_HASH:0:4})) i b p ok
  for i in $(seq 0 399); do
    b=$((20000 + ((seed + i) % 400) * 20))
    mkdir "${PARENT}/blocks/${b}" 2> /dev/null || continue
    ok=1; for p in $(seq "${b}" $((b + 19))); do if port_listening "${p}"; then ok=0; break; fi; done
    if [ "${ok}" = 1 ]; then echo "${WT_HASH}" > "${PARENT}/blocks/${b}/owner"; echo "${b}"; return 0; fi
    rmdir "${PARENT}/blocks/${b}" 2> /dev/null || true
  done
  return 1
}
if [ -f "${STATE}/ports.env" ]; then . "${STATE}/ports.env"; else
  PORT_BASE="$(pick_block)" || die "no free block of 20 ports between 20000 and 27999"
  echo "PORT_BASE=${PORT_BASE}" > "${STATE}/ports.env"
fi
API_PORT=$((PORT_BASE + 1)); STANDIN_PORT=$((PORT_BASE + 10)); PREVIEW_PORT=$((PORT_BASE + 11))
MINIO_PORT=$((PORT_BASE + 12))
export FHR_MINIO_PORT="${MINIO_PORT}" FHR_MINIO_NAME="fhr-minio-s3-${WT_HASH}" FHR_MINIO_NETWORK="supabase_network_${PROJECT}"
export STANDIN_PORT FHR_PREVIEW_PORT="${PREVIEW_PORT}" WEB_ORIGIN="http://127.0.0.1:${PREVIEW_PORT}"

build_workdir() {   # a Supabase workdir of our own: same config.toml with this project id and these ports; the code and the data files are the repo's, linked
  local src="${ROOT}/backend/supabase" dst="${WORK}/supabase" n old
  mkdir -p "${dst}"
  for n in migrations functions seed.sql tests; do ln -sfn "${src}/${n}" "${dst}/${n}"; done
  sed -E "s/^project_id = \".*\"/project_id = \"${PROJECT}\"/" "${src}/config.toml" > "${dst}/config.toml.tmp"
  for old in 54320 54321 54322 54323 54324 54325 54326 54327 54328 54329; do sed -i -E "s/\\b${old}\\b/$((PORT_BASE + old - 54320))/g" "${dst}/config.toml.tmp"; done
  sed -i -E "s/\\b8083\\b/$((PORT_BASE + 8))/g" "${dst}/config.toml.tmp"
  mv "${dst}/config.toml.tmp" "${dst}/config.toml"
}
build_workdir

# ---------------------------------------------------------------- readiness helper: a real signal, a bound, a clear error, no blind sleep
# wait_http <label> <url> <seconds> [extra curl args]: ok on any HTTP code below 500 except 000.
wait_http() {
  local label="$1" url="$2" secs="$3"; shift 3
  local end=$((SECONDS + secs)) code="000"
  while [ "${SECONDS}" -lt "${end}" ]; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$@" "${url}" 2> /dev/null || true)"
    case "${code}" in 000 | 5??) sleep 0.5 ;; *) return 0 ;; esac
  done
  say "${label} did not answer within ${secs} s (last HTTP ${code}) at ${url}"
  return 1
}
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2> /dev/null; }
kill_tree() { [ -n "${1:-}" ] || return 0; pkill -TERM -P "$1" 2> /dev/null || true; kill "$1" 2> /dev/null || true; }   # only pids this script recorded

# ---------------------------------------------------------------- teardown of what a --keep run (or a crashed run) left
teardown() {
  local STANDIN_PID="" FUNCTIONS_PID="" PREVIEW_PID="" SHIM="" MINIO=""
  [ -f "${UP}" ] && . "${UP}"
  if alive "${PREVIEW_PID}"; then kill_tree "${PREVIEW_PID}"; fi
  if alive "${FUNCTIONS_PID}"; then kill_tree "${FUNCTIONS_PID}"; fi
  if [ -n "${FUNCTIONS_PID}" ]; then
    # the CLI removes its edge runtime container when it gets SIGTERM; make sure, it is the one this run started
    docker rm -f "${EDGE}" > /dev/null 2>&1 || true
  fi
  if alive "${STANDIN_PID}"; then kill_tree "${STANDIN_PID}"; fi
  if [ "${MINIO}" = "1" ]; then bash scripts/ci/minio.sh stop > /dev/null 2>&1 || true; fi
  if [ "${SHIM}" = "1" ] || docker inspect "${PROXY_CONTAINER}" > /dev/null 2>&1; then
    # guard.sh refuses while R2_*/B2_* names are in the environment (the storage tests need R2_BUCKET and others): run the undo without them
    env $(env | cut -d= -f1 | grep -E '^(R2_|B2_)' | sed 's/^/-u /') bash "${GUARD_DIR}/untrust-standin.sh" || say "WARNING: could not undo the trust shim; 'supabase stop' removes it"
  fi
  rm -f "${UP}" "${STATE}/functions.env" "${STATE}/stack.env" "${STATE}/stack.vars" "${STATE}/minio-functions.env" "${STATE}/minio-test.env"
  rm -rf "${STATE}/web-dist"
}

if [ "${down}" = true ]; then
  teardown
  # only this worktree's project: the stack it started (its containers end in _${PROJECT}); another worktree's stack is never touched
  if docker ps -aq --filter "name=^supabase_.*_${PROJECT}\$" | grep -q .; then supabase stop --workdir "${WORK}" > /dev/null 2>&1 || true; fi
  say "down (project ${PROJECT})"; exit 0
fi

# ---------------------------------------------------------------- summary bookkeeping
declare -a S_NAME=() S_RESULT=() S_SECS=() S_DETAIL=()
record() { S_NAME+=("$1"); S_RESULT+=("$2"); S_SECS+=("$3"); S_DETAIL+=("$4"); }
started_stack=false
cleanup() {
  local rc=$?
  if [ "${keep}" = false ]; then
    say "cleaning up what this run started"
    teardown
    if [ "${started_stack}" = true ]; then say "stopping the stack this run started"; supabase stop --workdir "${WORK}" > /dev/null 2>&1 || true; fi
  else
    say "--keep: stand-in, shim, functions and preview stay up; stop them with: pnpm test:local --down"
  fi
  rm -f "${STATE}/lock.owner"
  exit "${rc}"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# ---------------------------------------------------------------- the stack
stack_up() { supabase status --workdir "${WORK}" -o env > /dev/null 2>&1 && [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:${API_PORT}/auth/v1/health" -H "apikey: x" || true)" != "000" ]; }
auth_has_ci_settings() { docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "${AUTH}" 2> /dev/null | grep -q '^GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID=fhr-standin-client$'; }

# Empties THIS worktree's database: stops its stack with --no-backup (removes the data volumes the CLI made) and removes the volume by its exact name.
# Only the project id of this worktree is ever named here (family-health-records-l<hash>), never the shared family-health-records stack.
reset_db_volume() {
  case "${PROJECT}" in family-health-records-l????????) ;; *) die "refusing to reset a database of project ${PROJECT}: not a worktree project id" ;; esac
  teardown
  supabase stop --no-backup --workdir "${WORK}" > /dev/null 2>&1 || true
  docker volume rm -f "supabase_db_${PROJECT}" > /dev/null 2>&1 || true
}
start_stack() {
  say "starting the Supabase stack (cached images, no registry pulls expected)"
  # check-ports.sh checks and may stop containers on CI's fixed ports (54321 ...): never here, where the ports are this worktree's own block
  export START_SUPABASE_PORT_CHECK=true
  bash scripts/ci/start-supabase.sh --workdir "${WORK}" -x studio,mailpit,imgproxy,realtime,postgres-meta > "${STATE}/logs/supabase-start.log" 2>&1 \
    || { tail -n 25 "${STATE}/logs/supabase-start.log"; die "supabase start failed (full log: ${STATE}/logs/supabase-start.log)"; }
  started_stack=true
}
# A database made with newer migrations, then a merge that adds older ones, makes `migration up` fail with MigrationMissingRemoteError, and a
# stopped stack with an old volume is started without any migration at all (stale schema, 500s that look like code bugs). The local data is
# disposable: on that error the volume is wiped and the stack started from the repository's migrations.
apply_migrations() {   # sets stack_reset=true when it had to reset
  local log="${STATE}/logs/migration-up.log"
  supabase migration up --local --workdir "${WORK}" > "${log}" 2>&1 && return 0
  if grep -qE 'MigrationMissingRemoteError|MigrationMissingLocalError|Found local migration files to be inserted before the last migration on remote' "${log}"; then
    say "local database is out of order with this checkout's migrations (an older one was added after newer ones were applied): resetting THIS worktree's database (${PROJECT}), the data is disposable"
    reset_db_volume; stack_reset=true; return 0
  fi
  tail -n 15 "${log}"; die "could not apply the pending migrations (log ${log}); try --fresh-stack"
}
ensure_stack() {
  local stack_reset=false
  if [ "${fresh}" = true ]; then
    say "--fresh-stack: stopping the stack and emptying this worktree's database volume"
    reset_db_volume
  fi
  if stack_up; then
    say "reusing the running Supabase stack"
    # A kept stack was started with the migrations of its time; apply the ones this checkout added since (a stale schema fails int and pgTAP alike).
    apply_migrations
    [ "${stack_reset}" = true ] && start_stack
  else
    start_stack
    apply_migrations   # an old volume is not migrated by `supabase start`
    [ "${stack_reset}" = true ] && start_stack
  fi
  FHR_STACK_ENV_TMP="${STATE}" bash scripts/ci/export-stack-env.sh --print > "${STATE}/stack.vars" || die "could not read the stack settings"
  set -a; . "${STATE}/stack.vars"; set +a
  wait_http "Auth" "${SUPABASE_URL}/auth/v1/health" 60 -H "apikey: ${SUPABASE_PUBLISHABLE_KEY}" || die "Auth is not healthy"
}

ensure_sign_in_stack() {   # stand-in + shim + functions, all or nothing; argument: the functions' upload cap ("" = default)
  auth_has_ci_settings || die "the running Auth container was not started with GOOGLE_WEB_CLIENT_ID=fhr-standin-client; run again with --fresh-stack"
  # reuse a --keep run's set when every piece still answers
  if [ -f "${UP}" ]; then
    local STANDIN_PID="" FUNCTIONS_PID="" GATEWAY=""
    . "${UP}"
    if alive "${STANDIN_PID}" && alive "${FUNCTIONS_PID}" \
       && curl -fsS --max-time 2 -o /dev/null "http://${GATEWAY}:${STANDIN_PORT}/.well-known/openid-configuration" 2> /dev/null \
       && curl -fsS --max-time 2 -o /dev/null "http://${GATEWAY}:${MINIO_PORT}/minio/health/live" 2> /dev/null \
       && [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X OPTIONS "${SUPABASE_URL}/functions/v1/ops-status" || true)" != "000" ]; then
      say "reusing the stand-in, shim and functions of the earlier --keep run"
      load_up; ensure_functions_cap "$1"; return 0
    fi
    say "the earlier --keep set is not healthy any more; rebuilding it"
    teardown
  fi
  # Our own project's edge runtime only: other worktrees run theirs under their own project id. One left by a crashed earlier run of this worktree is ours.
  if docker ps -aq --filter "name=^${EDGE}\$" | grep -q .; then say "removing the edge runtime container an earlier run of this worktree left (${EDGE})"; docker rm -f "${EDGE}" > /dev/null 2>&1 || true; fi
  local gw; gw="$(docker network inspect "${NETWORK}" -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}')"
  [ -n "${gw}" ] || die "no gateway address for ${NETWORK}"
  # the stand-in port must be free (nobody else's stand-in)
  if curl -fsS --max-time 1 -o /dev/null "http://${gw}:${STANDIN_PORT}/.well-known/openid-configuration" 2> /dev/null; then die "something already answers on ${gw}:${STANDIN_PORT} and it is not ours; stop it first"; fi

  say "starting the stand-in provider on ${gw}:${STANDIN_PORT} (the stack's Docker bridge only, not 0.0.0.0)"
  STANDIN_ISSUER=https://accounts.google.com STANDIN_HOST="${gw}" nohup node e2e/support/standin-oidc.ts > "${STATE}/logs/standin.log" 2>&1 9>&- &
  local standin_pid=$!
  wait_http "the stand-in" "http://${gw}:${STANDIN_PORT}/.well-known/openid-configuration" 20 || { cat "${STATE}/logs/standin.log"; kill "${standin_pid}" 2> /dev/null; die "the stand-in did not start"; }
  { echo "STANDIN_PID=${standin_pid}"; echo "GATEWAY=${gw}"; } > "${UP}"

  say "trust shim (sandbox mode of guard.sh): throw-away CA for accounts.google.com only, Auth restarts"
  bash "${GUARD_DIR}/trust-standin.sh" > "${STATE}/logs/shim.log" 2>&1 || { cat "${STATE}/logs/shim.log"; die "the trust shim failed (it refuses outside the sandbox checks)"; }
  echo "SHIM=1" >> "${UP}"
  wait_http "Auth after the restart" "${SUPABASE_URL}/auth/v1/health" 90 -H "apikey: ${SUPABASE_PUBLISHABLE_KEY}" || die "Auth did not come back"

  # The S3 stand-in for R2 and B2 (same script and image as CI). It listens on the stack's bridge gateway, like the stand-in provider.
  # The image is pulled through retry.sh when it is not cached locally (needs Docker Hub, the sandbox allows it).
  say "starting the S3 stand-in (MinIO, two private buckets) on ${gw}:${MINIO_PORT}"
  bash scripts/ci/minio.sh start --functions-env "${STATE}/minio-functions.env" --test-env "${STATE}/minio-test.env" > "${STATE}/logs/minio.log" 2>&1 9>&- \
    || { tail -n 20 "${STATE}/logs/minio.log"; echo "MINIO=1" >> "${UP}"; die "MinIO did not start (log: ${STATE}/logs/minio.log)"; }
  echo "MINIO=1" >> "${UP}"
  tail -n 1 "${STATE}/logs/minio.log"

  serve_functions "$1" "${gw}"
  load_up
}

serve_functions() {   # cap ("" = the S3 stand-in's default), gateway. Writes functions.env afresh and records FUNCTIONS_PID and FUNCTIONS_CAP in ${UP}.
  local cap="$1" gw="$2"
  warm_functions_cache
  say "serving the Edge Functions with the CI env file (upload cap: ${cap:-the stand-in default})"
  local jobs watch; jobs="$(openssl rand -hex 32)"; watch="$(openssl rand -hex 32)"
  ( umask 077; printf 'JOB_SECRET=%s\nWATCHDOG_SECRET=%s\n' "${jobs}" "${watch}" > "${STATE}/functions.env" )
  E2E_MAX_UPLOAD_BYTES="${cap}" RUNNER_TEMP="${STATE}" FUNCTIONS_ENV_FILE="${STATE}/functions.env" MINIO_ENV_FILE="${STATE}/minio-functions.env" FUNCTIONS_LOG_FILE="${STATE}/logs/functions-serve.log" FUNCTIONS_PID_FILE="${STATE}/functions.pid" \
    FHR_TEST_OIDC_JWKS_URL="http://${gw}:${STANDIN_PORT}/jwks.json" bash scripts/ci/serve-functions.sh > "${STATE}/logs/serve.log" 2>&1 9>&- \
    || { tail -n 30 "${STATE}/logs/serve.log"; [ -f "${STATE}/functions.pid" ] && echo "FUNCTIONS_PID=$(cat "${STATE}/functions.pid")" >> "${UP}"; die "functions did not come up (log: ${STATE}/logs/serve.log)"; }
  { echo "FUNCTIONS_PID=$(cat "${STATE}/functions.pid")"; echo "FUNCTIONS_CAP=${cap:-default}"; } >> "${UP}"
  grep -E 'warm-up|answered' "${STATE}/logs/serve.log" | sed 's/^/  /' | head -n 4
}

# The functions read their cap when they start. If the ones now serving have another cap (a `--keep` set, or `int` before `web` in one run), serve them again.
ensure_functions_cap() {   # cap ("" = default)
  local FUNCTIONS_PID="" FUNCTIONS_CAP="" GATEWAY=""
  . "${UP}"
  [ "${FUNCTIONS_CAP}" = "${1:-default}" ] && return 0
  say "serving the Edge Functions again: they run with upload cap ${FUNCTIONS_CAP:-unknown}, this part needs ${1:-the stand-in default}"
  kill_tree "${FUNCTIONS_PID}"
  docker rm -f "${EDGE}" > /dev/null 2>&1 || true
  sed -i '/^FUNCTIONS_/d' "${UP}"
  serve_functions "$1" "${GATEWAY}"
  load_up
}

# The sandbox's egress proxy re-signs HTTPS with its own CA (/root/.ccr/README.md). The edge runtime container (made by `supabase functions serve`,
# which has no way to add a CA) cannot reach registry.npmjs.org, so every function would answer 502 "UnknownIssuer". Its Deno cache lives in the
# named volume below, so fill that cache once with a throw-away container of the same image that does trust the CA. CI runners have direct
# internet and need none of this. Failures here only warn: the serve step then says what is wrong.
warm_functions_cache() {
  local ca=/root/.ccr/ca-bundle.crt vol="${EDGE}" fdir="${ROOT}/backend/supabase/functions" d n failed=0 image
  [ -f "${ca}" ] || return 0
  image="$(docker images --format '{{.Repository}}:{{.Tag}}' | grep -m1 '^supabase/edge-runtime:\|/supabase/edge-runtime:' || true)"
  [ -n "${image}" ] || { say "WARNING: no edge-runtime image to warm the function cache with"; return 0; }
  # Warm means: the volume itself holds the npm registry cache. A marker file in ${STATE} is not enough: `supabase stop --no-backup` (the database reset,
  # --fresh-stack) deletes the volume and `supabase start` makes an empty one with the same name, so the marker lied and every function answered 502
  # "UnknownIssuer" (seen in this sandbox on 21 Dec 2026: the volume was newer than warm.done and held an empty npm directory).
  # And in the versions the functions name now: after an update the cache of the old version is no help (seen on 29 Dec 2026: 2.120.1 cached, 2.121.0 asked for).
  local -a want=()
  mapfile -t want < <(grep -rhoE --include='*.ts' "npm:(@[a-z0-9._-]+/)?[a-z0-9._-]+@[0-9][0-9A-Za-z.-]*" "${fdir}" | sed -E 's#^npm:(.+)@([^@]+)$#/root/.cache/deno/npm/registry.npmjs.org/\1/\2#' | sort -u)
  if [ "${#want[@]}" -gt 0 ] && docker run --rm --entrypoint ls -v "${vol}:/root/.cache/deno" "${image}" -d "${want[@]}" > /dev/null 2>&1; then say "function cache already warm for this worktree"; return 0; fi
  say "warming the Edge Functions' dependency cache through the sandbox proxy CA"
  for d in "${fdir}"/*/; do
    n="$(basename "${d}")"; case "${n}" in _shared | tests) continue ;; esac
    docker run --rm --entrypoint edge-runtime -v "${vol}:/root/.cache/deno" -v "${ca}:/etc/ssl/certs/ca-certificates.crt:ro" -e DENO_TLS_CA_STORE=system \
      -v "${fdir}:${fdir}:ro" "${image}" bundle --entrypoint "${fdir}/${n}/index.ts" --output /tmp/warm.eszip --timeout 90 > "${STATE}/logs/warm-${n}.log" 2>&1 || { failed=$((failed + 1)); say "WARNING: could not warm ${n} (log ${STATE}/logs/warm-${n}.log)"; }
  done
  say "function cache warmed (${failed} failed)"
  [ "${failed}" -eq 0 ] || say "WARNING: ${failed} function(s) not warmed; they will answer 502 if they need a package from the registry"
}

load_up() {
  local GATEWAY=""
  . "${UP}"
  set -a
  . <(grep -vE '^(R2_|B2_)' "${STATE}/functions.env")   # without the S3 keys and endpoints the functions get (the tests read only minio-test.env)
  . "${STATE}/minio-test.env"     # R2_BUCKET, B2_DOCS_BUCKET, R2_ROUTING_THRESHOLD_BYTES, SIGNED_URL_TTL_SECONDS (no key, no secret)
  STANDIN_URL="http://${GATEWAY}:${STANDIN_PORT}"
  FHR_TEST_OIDC_JWKS_URL="http://${GATEWAY}:${STANDIN_PORT}/jwks.json"
  FUNCTIONS_LOG_FILE="${STATE}/logs/functions-serve.log"
  set +a
}

ensure_web() {   # E2E build into a folder outside the repository, then the preview server on this worktree's preview port
  local out="${STATE}/web-dist"
  if [ "${build}" = true ] || [ ! -d "${out}" ]; then
    say "building the E2E web build into ${out} (outside the repository: apps/web/dist stays untouched)"
    # The signed storage links point at the MinIO stand-in on the stack's Docker bridge (not 127.0.0.1), so that is the origin the page's CSP must allow.
    local gw; gw="$( . "${UP}" > /dev/null 2>&1; echo "${GATEWAY:-127.0.0.1}" )"
    VITE_E2E_MAX_UPLOAD_BYTES="${E2E_CAP}" VITE_E2E_REMOVAL_THRESHOLDS="${E2E_REMOVAL_THRESHOLDS}" VITE_E2E_STANDIN=1 VITE_PRIVACY_CONTACT_NAME="Example Contact Person With A Very Long Name To Wrap" VITE_PRIVACY_CONTACT_EMAIL="example-person-who-answers-privacy-questions@family-health-records.invalid" VITE_STORAGE_ORIGINS="http://${gw}:${MINIO_PORT}" VITE_SUPABASE_URL="${SUPABASE_URL}" VITE_SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY}" \
      pnpm --filter @fhr/web exec vite build --outDir "${out}" --emptyOutDir > "${STATE}/logs/web-build.log" 2>&1 \
      || { tail -n 25 "${STATE}/logs/web-build.log"; die "the web build failed"; }
    node scripts/ci/check-release-artefacts.mjs --expect-found --web "${out}" > /dev/null || die "positive control failed: the E2E build does not hold the test switch"
  fi
  export FHR_WEB_DIST="${out}"   # e2e/support/headers-server.ts serves this build with its real _headers (STORY-001 AC9)
  local PREVIEW_PID=""
  [ -f "${UP}" ] && . "${UP}"
  if alive "${PREVIEW_PID}" && curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:${PREVIEW_PORT}/ 2> /dev/null; then say "reusing the preview server"; return 0; fi
  if curl -s --max-time 1 -o /dev/null http://127.0.0.1:${PREVIEW_PORT}/ 2> /dev/null; then die "port ${PREVIEW_PORT} is taken by a process that is not ours; stop it first"; fi
  ( cd apps/web && exec nohup node_modules/.bin/vite preview --outDir "${out}" --host 127.0.0.1 --port "${PREVIEW_PORT}" --strictPort > "${STATE}/logs/preview.log" 2>&1 9>&- ) &
  echo "PREVIEW_PID=$!" >> "${UP}"
  wait_http "the preview server" http://127.0.0.1:${PREVIEW_PORT}/ 30 || { cat "${STATE}/logs/preview.log"; die "preview server did not start"; }
}

# ---------------------------------------------------------------- run one part
detail_of() { # last useful result line of a log
  grep -E '^\s*(Tests|Test Files)\s|^\s*[0-9]+ (passed|failed)|[0-9]+ passed|pass [0-9]+|Result: (PASS|FAIL)|# (pass|fail) ' "$1" | tail -n 3 | sed 's/^ *//' | paste -sd' ' - | cut -c1-110
}
run_part() { # name, log, command...
  local name="$1" log="${STATE}/logs/$2.log" t0=$SECONDS rc; shift 2
  say "running ${name}"
  "$@" > "${log}" 2>&1; rc=$?
  [ "${rc}" -eq 0 ] || tail -n 30 "${log}"
  record "${name}" "$([ "${rc}" -eq 0 ] && echo PASS || echo FAIL)" "$((SECONDS - t0))" "$(detail_of "${log}") (log ${log})"
  return "${rc}"
}

overall=0
need_signin=false; { want int || want web; } && need_signin=true
need_stack=false; { want db || want int || want web; } && need_stack=true

if [ "${need_stack}" = true ]; then t0=$SECONDS; ensure_stack; record "stack" "READY" "$((SECONDS - t0))" "$([ "${started_stack}" = true ] && echo started || echo reused)"; fi
fn_cap=""; want int || fn_cap="${E2E_CAP}"   # `int` runs first; `web` changes the cap before it starts
if [ "${need_signin}" = true ]; then t0=$SECONDS; ensure_sign_in_stack "${fn_cap}"; record "stand-in, shim, functions" "READY" "$((SECONDS - t0))" "STANDIN_URL=${STANDIN_URL}"; fi
if want web; then t0=$SECONDS; ensure_web; record "web build and preview" "READY" "$((SECONDS - t0))" ""; fi

if want unit; then
  if [ "${#f_unit[@]}" -eq 0 ]; then run_part "unit" unit pnpm test || overall=1
  else
    for f in "${f_unit[@]}"; do
      pkg="$(dirname "${f}")"; while [ "${pkg}" != "." ] && [ ! -f "${pkg}/package.json" ]; do pkg="$(dirname "${pkg}")"; done
      case "${f}" in *.mjs) run_part "unit ${f}" "unit-$(basename "${f}")" node --test "${f}" || overall=1 ;;
        *) run_part "unit ${f}" "unit-$(basename "${f}")" pnpm --dir "${pkg}" exec vitest run "${f#"${pkg}"/}" || overall=1 ;; esac
    done
  fi
fi
# pgTAP starts from a known state. A reused stack holds what earlier int and web runs left (the sign-in stand-in's invites made the "no invite exists" checks
# of the invite pgTAP files fail), so empty every table of the public schema except the seeded consent_text_versions, delete the auth users and drop the web
# harness's test-only trigger. Same idea as resetSql in e2e/support/seed.ts, for all tables; fast (no `supabase db reset`, which restarts Auth and loses the trust shim).
reset_for_pgtap() {
  docker exec -i "supabase_db_${PROJECT}" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q > "${STATE}/logs/db-reset.log" 2>&1 <<'SQL'
do $$ declare t text; begin
  for t in select quote_ident(tablename) from pg_tables where schemaname = 'public' and tablename <> 'consent_text_versions' loop
    execute 'truncate table public.' || t || ' cascade';
  end loop;
end $$;
delete from auth.users;
drop trigger if exists e2e_choose_look on public.accounts;
drop schema if exists e2e cascade;
SQL
}
if want db; then
  reset_for_pgtap || { cat "${STATE}/logs/db-reset.log"; die "could not reset the database before pgTAP (log ${STATE}/logs/db-reset.log)"; }
  run_part "db (pgTAP)" db supabase test db --workdir "${WORK}" || overall=1
fi
if want int; then
  if [ "${#files[@]}" -eq 0 ] || [ "${#f_int_backend[@]}" -gt 0 ]; then
    rel=(); for f in "${f_int_backend[@]}"; do rel+=("${f#backend/supabase/}"); done
    run_part "int backend ${rel[*]:-(all)}" int-backend pnpm --filter @fhr/backend exec vitest run --config vitest.int.config.ts "${rel[@]}" || overall=1
  fi
  if [ "${#files[@]}" -eq 0 ] || [ "${#f_int_ops[@]}" -gt 0 ]; then
    rel=(); for f in "${f_int_ops[@]}"; do rel+=("${f#ops/}"); done
    run_part "int ops ${rel[*]:-(all)}" int-ops pnpm --filter @fhr/ops exec vitest run --config vitest.int.config.ts "${rel[@]}" || overall=1
  fi
fi
if want web; then
  ensure_functions_cap "${E2E_CAP}"
  export E2E_MAX_UPLOAD_BYTES="${E2E_CAP}"   # the specs read it
  pw=(pnpm --filter @fhr/web exec playwright test --project=chromium)
  [ -n "${grep_text}" ] && pw+=(-g "${grep_text}")
  [ "${#pw_extra[@]}" -gt 0 ] && pw+=("${pw_extra[@]}")
  for f in "${f_web[@]}"; do pw+=("${f#e2e/web/}"); done
  FHR_CHROMIUM_PATH="${FHR_CHROMIUM_PATH:-/opt/pw-browsers/chromium}"; export FHR_CHROMIUM_PATH
  [ -x "${FHR_CHROMIUM_PATH}" ] || die "no Chromium at ${FHR_CHROMIUM_PATH}; set FHR_CHROMIUM_PATH"
  run_part "web e2e (chromium)${f_web[*]:+ ${f_web[*]}}" web "${pw[@]}" || overall=1
fi

# ---------------------------------------------------------------- the release-artefact check still passes
if [ -d apps/web/dist ]; then
  t0=$SECONDS
  if node scripts/ci/check-no-standin-in-artefacts.ts apps/web/dist > "${STATE}/logs/artefacts.log" 2>&1; then record "release artefacts clean" "PASS" "$((SECONDS - t0))" "apps/web/dist"; else cat "${STATE}/logs/artefacts.log"; record "release artefacts clean" "FAIL" "$((SECONDS - t0))" "apps/web/dist"; overall=1; fi
fi

echo
echo "================ test:local summary ================"
printf '%-34s %-6s %6s  %s\n' PART RESULT SECS DETAIL
for i in "${!S_NAME[@]}"; do printf '%-34s %-6s %6s  %s\n' "${S_NAME[$i]}" "${S_RESULT[$i]}" "${S_SECS[$i]}" "${S_DETAIL[$i]}"; done
echo "CI-only here: Android (no /dev/kvm), Firefox and WebKit (cannot be downloaded)."
[ "${overall}" -eq 0 ] && echo "RESULT: PASS" || echo "RESULT: FAIL"
exit "${overall}"
