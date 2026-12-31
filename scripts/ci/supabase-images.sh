#!/usr/bin/env bash
# Supabase image cache helper (docs/CI.md, "Supabase image cache").
#   supabase-images.sh seed <tar>   start the full local stack once (pulls every image, with the registry retry of start-supabase.sh), stop it,
#                                   and `docker save` every supabase image (public.ecr.aws, ghcr.io or Docker Hub) and the pinned Node image into <tar>. Prints the size.
#   supabase-images.sh load <tar>   `docker load` the tarball, then delete it. Prints the image count.
# Needs the Supabase CLI on PATH and the job env that supabase start needs (GOOGLE_WEB_CLIENT_ID, SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET).
set -euo pipefail
cmd="${1:?usage: supabase-images.sh seed|load <tar>}"; tar="${2:?tar path}"
case "${cmd}" in
  seed)
    bash scripts/ci/start-supabase.sh --workdir backend
    supabase stop --no-backup --workdir backend
    # The CLI pulls from public.ecr.aws and, when that fails, the same image from ghcr.io/supabase and then Docker Hub (its built-in list), where five have their own names. It looks for a local image
    # under all three names before it pulls, so an image saved under any of them is used (docs/CI.md, "Supabase image cache").
    mapfile -t images < <(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^(((public\.ecr\.aws|ghcr\.io)/)?supabase/|(kong|postgrest/postgrest|axllent/mailpit|darthsim/imgproxy|timberio/vector):)' | sort -u)
    [ "${#images[@]}" -gt 0 ] || { echo "::error::no supabase images found after supabase start"; exit 1; }
    # the pinned Node image goes into the same tarball, so no later job pulls it from Docker Hub (scripts/ci/node-image.sh)
    if node_tag="$(bash "$(dirname "${BASH_SOURCE[0]}")/node-image.sh")"; then images+=("${node_tag}"); else echo "::warning title=Node image not cached::the jobs pull it themselves"; fi
    docker save -o "${tar}" "${images[@]}"
    size="$(du -h "${tar}" | cut -f1)"
    echo "saved ${#images[@]} images, ${size}"
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
      printf '### Supabase image cache\n\n%s images, tarball %s (before the cache compresses it):\n\n```\n%s\n```\n' "${#images[@]}" "${size}" "$(printf '%s\n' "${images[@]}")" >> "${GITHUB_STEP_SUMMARY}"
    fi
    ;;
  load)
    docker load -i "${tar}" | tail -n 3
    rm -f "${tar}"
    ;;
  *) echo "usage: supabase-images.sh seed|load <tar>" >&2; exit 2 ;;
esac
