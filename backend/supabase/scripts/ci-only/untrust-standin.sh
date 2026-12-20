#!/usr/bin/env bash
# Undoes trust-standin.sh for the sandbox runner (scripts/ci/test-local.sh): removes the name-giving container, takes the throw-away CA out of
# the Auth container's root bundle (everything from our marker line to the end of the file, which is all that trust-standin.sh appends),
# restarts Auth, and removes the PKI folders under the throwaway directory. Safe to run twice. A CI job needs none of this (the VM goes away).
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$HERE/guard.sh"
PROXY_CONTAINER=${PROXY_CONTAINER:-fhr-standin-tls}
WORK="${RUNNER_TEMP:-${FHR_SANDBOX_TMP:-}}"
docker rm -f "$PROXY_CONTAINER" >/dev/null 2>&1 || true
if docker exec -u root "$AUTH_CONTAINER" grep -q '# fhr-standin-test-ca' /etc/ssl/certs/ca-certificates.crt 2>/dev/null; then
  docker exec -u root "$AUTH_CONTAINER" sh -c 'sed -i "/^# fhr-standin-test-ca\$/,\$d" /etc/ssl/certs/ca-certificates.crt; rm -f /tmp/fhr-standin-ca.pem'
  docker restart "$AUTH_CONTAINER" >/dev/null
  echo "stand-in CA removed from $AUTH_CONTAINER, Auth restarted"
else
  echo "no stand-in CA in $AUTH_CONTAINER"
fi
if [ -n "$WORK" ]; then rm -rf "$WORK"/standin-pki.* 2>/dev/null || true; fi
