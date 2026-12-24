#!/usr/bin/env bash
# S3 stand-in for Cloudflare R2 and Backblaze B2 in the storage tests (docs/CI.md, "S3 stand-in: MinIO"). Throwaway, local, no telemetry.
#   minio.sh start --functions-env <file> --test-env <file>
#       starts the pinned MinIO image (scripts/ci/minio-image.txt) on the local Supabase stack's Docker bridge gateway, port 54991, with random
#       credentials, creates the two private buckets, checks anonymous access is refused, and writes two KEY=VALUE files (mode 600):
#         --functions-env  for `supabase functions serve --env-file` (serve-functions.sh appends it via MINIO_ENV_FILE): endpoints, keys, buckets, threshold, TTL
#         --test-env       for the test process: R2_BUCKET, B2_DOCS_BUCKET, R2_ROUTING_THRESHOLD_BYTES, SIGNED_URL_TTL_SECONDS (no key, no secret)
#   minio.sh stop                 remove the container and its data volume
#   minio.sh seed <tar>           pull the image if needed and `docker save` it (CI image cache, .github/actions/minio-image)
#   minio.sh load <tar>           `docker load` the tarball, then delete it
# Needs Docker, curl, openssl, node. `start` needs the Supabase stack up (its Docker network gives the address both the host and the edge runtime reach).
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAME="${FHR_MINIO_NAME:-fhr-minio-s3}"
PORT="${FHR_MINIO_PORT:-54991}"
NETWORK="${FHR_MINIO_NETWORK:-supabase_network_family-health-records}"
LOCAL_TAG="fhr-minio:pinned"
R2_BUCKET_NAME="fhr-test-r2-docs"; B2_BUCKET_NAME="fhr-test-b2-docs"; BACKUPS_BUCKET_NAME="fhr-test-backups"
THRESHOLD_BYTES="${FHR_R2_ROUTING_THRESHOLD_BYTES:-5000000}"; TTL_SECONDS=3
# The upload cap of the tests: PROVISIONAL, the engines' input limit (packages/core/src/pdf/limits.ts maxInputBytes, 64 MiB; TL-7 decides the real one). Not pinned by any test.
MAX_UPLOAD_BYTES_VALUE="${FHR_MAX_UPLOAD_BYTES:-67108864}"
say() { printf '[minio] %s\n' "$*"; }
die() { printf '::error title=MinIO::%s\n' "$*" >&2; exit 1; }

image="$(grep -v '^[[:space:]]*#' "${here}/minio-image.txt" | grep -v '^[[:space:]]*$' | head -n 1)"
[[ "${image}" =~ ^[a-z0-9./_-]+(:[A-Za-z0-9._-]+)?@sha256:[0-9a-f]{64}$ ]] || die "scripts/ci/minio-image.txt does not hold an image pinned by digest (name[:tag]@sha256:<64 hex>)"

ensure_image() {
  if docker image inspect "${LOCAL_TAG}" > /dev/null 2>&1; then say "image present (${LOCAL_TAG})"; return 0; fi
  say "pulling ${image}"
  bash "${here}/retry.sh" --label minio-pull --class registry --tries 4 --delay "${FHR_PULL_DELAY:-20}" -- docker pull "${image}"
  docker image inspect "${image}" --format '{{join .RepoDigests " "}}' | grep -q "${image#*@}" || die "the pulled image does not carry the pinned digest"
  docker tag "${image}" "${LOCAL_TAG}"
}

cmd="${1:-}"; shift || true
case "${cmd}" in
  seed) tar="${1:?usage: minio.sh seed <tar>}"; ensure_image; docker save -o "${tar}" "${LOCAL_TAG}"; say "saved $(du -h "${tar}" | cut -f1)" ;;
  load) tar="${1:?usage: minio.sh load <tar>}"; docker load -i "${tar}" | tail -n 2; rm -f "${tar}" ;;
  stop) docker rm -fv "${NAME}" > /dev/null 2>&1 || true; say "stopped" ;;
  start)
    fenv=""; tenv=""
    while [ "$#" -gt 0 ]; do case "$1" in --functions-env) fenv="$2"; shift 2 ;; --test-env) tenv="$2"; shift 2 ;; *) die "unknown option $1" ;; esac; done
    [ -n "${fenv}" ] && [ -n "${tenv}" ] || die "usage: minio.sh start --functions-env <file> --test-env <file>"
    ensure_image
    # The address: the Supabase network's gateway. The runner (the tests, which fetch presigned URLs) and the edge runtime container (which signs and
    # may call S3) both reach it, and it is a bridge address: not reachable from outside the machine. 127.0.0.1 would not do: inside the edge runtime
    # container it is the container itself, and a presigned URL names the host it was signed for.
    gw="${FHR_MINIO_HOST:-$(docker network inspect "${NETWORK}" -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}' 2> /dev/null || true)}"
    [ -n "${gw}" ] || die "no gateway address for ${NETWORK}: start the Supabase stack first"
    docker rm -fv "${NAME}" > /dev/null 2>&1 || true
    user="fhr$(openssl rand -hex 6)"; pass="$(openssl rand -hex 16)"
    if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::${user}"; echo "::add-mask::${pass}"; fi
    export MINIO_ROOT_USER="${user}" MINIO_ROOT_PASSWORD="${pass}"
    # No telemetry (sources in docs/CI.md): MINIO_UPDATE=off stops the start-up update check against dl.min.io, MINIO_CALLHOME_ENABLE=off is already
    # the default (callhome needs a SUBNET registration), MINIO_BROWSER=off serves no web console. The container has no published port but the S3 one.
    docker run -d --name "${NAME}" --memory 768m -p "${gw}:${PORT}:9000" \
      -e MINIO_ROOT_USER -e MINIO_ROOT_PASSWORD -e MINIO_UPDATE=off -e MINIO_CALLHOME_ENABLE=off -e MINIO_BROWSER=off \
      "${LOCAL_TAG}" > /dev/null
    endpoint="http://${gw}:${PORT}"
    # The Bitnami entrypoint first starts MinIO in the background for its own setup and stops it again about 5 s later; only the line
    # "** Starting MinIO **" means the real server is starting, so a health answer before it must not be trusted.
    ok=0
    for _ in $(seq 1 60); do
      if docker logs "${NAME}" 2>&1 | grep -q '\*\* Starting MinIO \*\*' && curl -fsS --max-time 2 -o /dev/null "${endpoint}/minio/health/live" 2> /dev/null; then ok=1; break; fi
      docker inspect -f '{{.State.Running}}' "${NAME}" 2> /dev/null | grep -q true || break
      sleep 1
    done
    if [ "${ok}" != 1 ]; then docker logs --tail 30 "${NAME}" 2>&1 | sed 's/^/  minio: /'; die "MinIO did not answer on ${endpoint} within 60 s"; fi
    export S3_ACCESS_KEY_ID="${user}" S3_SECRET_ACCESS_KEY="${pass}" S3_REGION=us-east-1
    for b in "${R2_BUCKET_NAME}" "${B2_BUCKET_NAME}" "${BACKUPS_BUCKET_NAME}"; do node "${here}/s3-sigv4.mjs" create-bucket "${endpoint}" "${b}" || die "could not create bucket ${b}"; done
    # Private only: a request without credentials must be refused, for the bucket and for an object in it.
    for b in "${R2_BUCKET_NAME}" "${B2_BUCKET_NAME}"; do
      for path in "${b}/" "${b}/anonymous-probe"; do
        code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "${endpoint}/${path}" || true)"
        [ "${code}" = "403" ] || die "anonymous GET ${path} answered HTTP ${code}, expected 403"
      done
    done
    say "MinIO up on ${endpoint}; buckets ${R2_BUCKET_NAME} and ${B2_BUCKET_NAME} are private (anonymous GET answers 403)"
    # Names: ADR-004 secret names, plus the two this stand-in needs (R2_S3_ENDPOINT, R2_REGION), which the presigner reads when set (docs/CI.md).
    ( umask 077
      { printf 'R2_ACCOUNT_ID=minio-local\nR2_S3_ENDPOINT=%s\nR2_REGION=us-east-1\nR2_ACCESS_KEY_ID=%s\nR2_SECRET_ACCESS_KEY=%s\nR2_BUCKET=%s\n' "${endpoint}" "${user}" "${pass}" "${R2_BUCKET_NAME}"
        printf 'B2_S3_ENDPOINT=%s\nB2_REGION=us-east-1\nB2_DOCS_KEY_ID=%s\nB2_DOCS_APPLICATION_KEY=%s\nB2_DOCS_BUCKET=%s\n' "${endpoint}" "${user}" "${pass}" "${B2_BUCKET_NAME}"
        printf 'B2_TOMBSTONE_BUCKET=%s\nB2_TOMBSTONE_KEY_ID=%s\nB2_TOMBSTONE_APPLICATION_KEY=%s\n' "${BACKUPS_BUCKET_NAME}" "${user}" "${pass}"
        printf 'R2_ROUTING_THRESHOLD_BYTES=%s\nSIGNED_URL_TTL_SECONDS=%s\nMAX_UPLOAD_BYTES=%s\n' "${THRESHOLD_BYTES}" "${TTL_SECONDS}" "${MAX_UPLOAD_BYTES_VALUE}"; } > "${fenv}"
      printf 'R2_BUCKET=%s\nB2_DOCS_BUCKET=%s\nR2_ROUTING_THRESHOLD_BYTES=%s\nSIGNED_URL_TTL_SECONDS=%s\nMAX_UPLOAD_BYTES=%s\n' "${R2_BUCKET_NAME}" "${B2_BUCKET_NAME}" "${THRESHOLD_BYTES}" "${TTL_SECONDS}" "${MAX_UPLOAD_BYTES_VALUE}" > "${tenv}" )
    ;;
  *) echo "usage: minio.sh start --functions-env <file> --test-env <file> | stop | seed <tar> | load <tar>" >&2; exit 2 ;;
esac
