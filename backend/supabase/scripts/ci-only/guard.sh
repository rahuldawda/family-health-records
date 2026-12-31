#!/usr/bin/env bash
# Sourced by every script in this folder. These scripts weaken TLS trust on purpose, for the CI-only stand-in OIDC provider
# (OD-019). They refuse to run anywhere but (a) a GitHub Actions job or (b) the sanctioned cloud-sandbox mode below, and in both
# cases only against the local Supabase stack's own Auth container.
#
# (b) Sandbox mode (docs/CI.md, "Local fast loop"): an explicit opt-in, FHR_SANDBOX_E2E=1, AND every check below. CI and GITHUB_ACTIONS are
# never faked: in sandbox mode they must be unset. Each check is a fact that is verified here, none is taken on trust from a single variable.
#   1 opt-in              FHR_SANDBOX_E2E is exactly 1
#   2 not a CI-lookalike  CI and GITHUB_ACTIONS are both unset or empty (a half-set pair is a fake, refused)
#   3 Linux, root         `uname -s` is Linux and the user is uid 0: a developer laptop is neither in practice
#   4 sandbox image       the cloud sandbox runner's markers: IS_SANDBOX=1, CLAUDE_CODE_REMOTE=true, and its proxy CA /root/.ccr/ca-bundle.crt
#                         exists, is a regular file owned by root and not writable by others (a file a laptop user cannot have made)
#   5 no desktop session  DISPLAY, WAYLAND_DISPLAY and an XDG_SESSION_TYPE of x11/wayland are all absent
#   6 no release material no deploy, backup, signing or store credential in the environment, and no signing keystore under $HOME;
#                         the Supabase project is not linked to a remote (backend/supabase/.temp/project-ref absent)
#   7 local Docker only   DOCKER_HOST unset or a unix socket, so `docker cp`/`restart` can only touch this machine's own containers
#   8 a throwaway dir     FHR_SANDBOX_TMP names an existing directory owned by us with mode 700 (the runner scripts/ci/test-local.sh makes it)
set -euo pipefail

mode=""
if [ "${CI:-}" = "true" ] && [ "${GITHUB_ACTIONS:-}" = "true" ]; then
  mode="ci"
elif [ "${FHR_SANDBOX_E2E:-}" = "1" ]; then
  problems=()
  if [ -n "${CI:-}" ] || [ -n "${GITHUB_ACTIONS:-}" ]; then problems+=("CI or GITHUB_ACTIONS is set: sandbox mode never runs next to a faked or real CI environment"); fi
  if [ "$(uname -s)" != "Linux" ] || [ "$(id -u)" != "0" ]; then problems+=("not Linux as root"); fi
  if [ "${IS_SANDBOX:-}" != "1" ] || [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then problems+=("the cloud sandbox markers IS_SANDBOX=1 and CLAUDE_CODE_REMOTE=true are missing"); fi
  ca=/root/.ccr/ca-bundle.crt
  if [ ! -f "$ca" ] || [ -L "$ca" ] || [ "$(stat -c '%u' "$ca" 2>/dev/null)" != "0" ] || [ -n "$(find "$ca" -maxdepth 0 -perm /022 2>/dev/null)" ]; then problems+=("$ca is missing, a link, not root-owned or writable by others"); fi
  if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] || [[ "${XDG_SESSION_TYPE:-}" =~ ^(x11|wayland)$ ]]; then problems+=("a desktop session is present (developer machine)"); fi
  held="$(env | cut -d= -f1 | grep -E '^(SUPABASE_ACCESS_TOKEN|SUPABASE_DB_PASSWORD|SUPABASE_DB_POOLER_URL|B2_[A-Z0-9_]+|R2_[A-Z0-9_]+|CLOUDFLARE_[A-Z0-9_]+|AGE_[A-Z0-9_]+|EXPO_TOKEN|EAS_[A-Z0-9_]+|GOOGLE_PLAY_[A-Z0-9_]+|[A-Z0-9_]*KEYSTORE[A-Z0-9_]*|ANDROID_KEY[A-Z0-9_]*)$' | paste -sd, - || true)"
  if [ -n "$held" ]; then problems+=("release or deploy credentials are in the environment ($held; names only)"); fi
  if [ -n "$(find "${HOME:-/nonexistent}" -maxdepth 3 \( -name '*.keystore' -o -name '*.jks' \) -not -path '*/node_modules/*' 2>/dev/null | head -n 1)" ]; then problems+=("a signing keystore exists under HOME"); fi
  guard_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
  if [ -e "$guard_root/backend/supabase/.temp/project-ref" ]; then problems+=("the Supabase project is linked to a remote (.temp/project-ref)"); fi
  case "${DOCKER_HOST:-unix://}" in unix://*) ;; *) problems+=("DOCKER_HOST is not a local unix socket") ;; esac
  tmp="${FHR_SANDBOX_TMP:-}"
  if [ -z "$tmp" ] || [ ! -d "$tmp" ] || [ -L "$tmp" ] || [ "$(stat -c '%u %a' "$tmp" 2>/dev/null)" != "$(id -u) 700" ]; then problems+=("FHR_SANDBOX_TMP is not an existing 700 directory of ours"); fi
  if [ "${#problems[@]}" -gt 0 ]; then
    echo "refused: FHR_SANDBOX_E2E=1 was given but this is not a throwaway cloud sandbox:" >&2
    printf '  - %s\n' "${problems[@]}" >&2
    exit 78
  fi
  mode="sandbox"
else
  echo "refused: ci-only script (needs CI=true and GITHUB_ACTIONS=true, or FHR_SANDBOX_E2E=1 inside the cloud sandbox: docs/CI.md)" >&2; exit 78
fi
export FHR_SHIM_MODE="$mode"

AUTH_CONTAINER=${AUTH_CONTAINER:-supabase_auth_family-health-records}
NETWORK=${NETWORK:-supabase_network_family-health-records}
label=$(docker inspect -f '{{index .Config.Labels "com.supabase.cli.project"}}|{{.Config.Image}}' "$AUTH_CONTAINER" 2>/dev/null || true)
case "$label" in
  # the three names the Supabase CLI has built in for the Auth image: public.ecr.aws first, ghcr.io/supabase when that refuses, Docker Hub last (job 163781200602); nothing broader is accepted
  family-health-records\|supabase/gotrue:*|family-health-records\|public.ecr.aws/supabase/gotrue:*|family-health-records\|ghcr.io/supabase/gotrue:*) ;;
  # the local loop's per-worktree stack (scripts/ci/test-local.sh, project id family-health-records-l<8 hex>)
  family-health-records-l[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]\|supabase/gotrue:*|family-health-records-l[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]\|public.ecr.aws/supabase/gotrue:*|family-health-records-l[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]\|ghcr.io/supabase/gotrue:*) ;;
  *) echo "refused: $AUTH_CONTAINER is not the local Supabase CLI stack's Auth container" >&2; exit 78 ;;
esac
docker network inspect "$NETWORK" >/dev/null 2>&1 || { echo "refused: network $NETWORK not found" >&2; exit 78; }
