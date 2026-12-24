#!/usr/bin/env bash
# Makes the pinned Node image (scripts/ci/node-image.txt) available under a local tag and prints that tag (docs/CI.md, "Supabase image cache").
# `docker save` / `load` loses the digest of a pulled image, so a `docker run <name>@sha256:...` after a load would go to Docker Hub again: run the printed
# tag instead. The tag holds the digest, so a new pin is a new tag. Pulls only when the tag is absent (no image cache), with back-off.
#   usage: node-image.sh            (stdout: the tag, nothing else)
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
image="$(grep -v '^[[:space:]]*#' "${here}/node-image.txt" | grep -v '^[[:space:]]*$' | head -n 1)"
[[ "${image}" =~ ^[a-z0-9./_-]+(:[A-Za-z0-9._-]+)?@sha256:[0-9a-f]{64}$ ]] || { echo "::error::scripts/ci/node-image.txt does not hold an image pinned by digest" >&2; exit 1; }
digest="${image#*@sha256:}"
tag="fhr-node:${digest:0:12}"
if ! docker image inspect "${tag}" > /dev/null 2>&1; then
  bash "${here}/retry.sh" --label node-image-pull --class registry --tries 4 --delay "${FHR_PULL_DELAY:-20}" -- docker pull "${image}" >&2
  docker image inspect "${image}" --format '{{join .RepoDigests " "}}' | grep -q "sha256:${digest}" || { echo "::error::the pulled Node image does not carry the pinned digest" >&2; exit 1; }
  docker tag "${image}" "${tag}"
fi
echo "${tag}"
