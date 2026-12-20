#!/usr/bin/env bash
# CI-only (or the sandbox mode of guard.sh). Makes the local Supabase Auth container trust and reach "accounts.google.com" as the stand-in OIDC provider, so
# signInWithIdToken(provider google) accepts stand-in tokens (GoTrue hard-codes the Google issuer, token_oidc.go:69-73).
# Needs: the stack is up; the stand-in runs on the host at 0.0.0.0:54990 with STANDIN_ISSUER=https://accounts.google.com.
# Effect: throw-away CA (valid for accounts.google.com only) appended to the Auth container's roots, Auth restarted, and a
# container with the network alias accounts.google.com terminates TLS and forwards to the stand-in. Undo: supabase stop.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
. "$HERE/guard.sh"
WORK="${RUNNER_TEMP:-${FHR_SANDBOX_TMP:-}}"; : "${WORK:?RUNNER_TEMP (GitHub Actions) or FHR_SANDBOX_TMP (sandbox mode) must be set}"
PKI=$(mktemp -d "$WORK/standin-pki.XXXXXX"); chmod 755 "$PKI"
GATEWAY=$(docker network inspect "$NETWORK" -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}')
PROXY_CONTAINER=${PROXY_CONTAINER:-fhr-standin-tls}
# node:22-alpine pinned by digest (the multi-arch index, from Docker Hub on 19 Dec 2026; update it on purpose, not by tag drift)
NODE_IMAGE=node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400

openssl req -x509 -newkey rsa:2048 -nodes -keyout "$PKI/ca.key" -out "$PKI/ca.pem" -days 1 -subj "/CN=fhr-standin-test-ca" \
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" -addext "nameConstraints=critical,permitted;DNS:accounts.google.com" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -keyout "$PKI/leaf.key" -out "$PKI/leaf.csr" -subj "/CN=accounts.google.com" 2>/dev/null
printf "subjectAltName=DNS:accounts.google.com\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n" > "$PKI/ext.cnf"
openssl x509 -req -in "$PKI/leaf.csr" -CA "$PKI/ca.pem" -CAkey "$PKI/ca.key" -CAcreateserial -out "$PKI/leaf.pem" -days 1 -extfile "$PKI/ext.cnf" 2>/dev/null
rm -f "$PKI/ca.key" "$PKI/ca.srl" "$PKI/leaf.csr"          # the CA can never sign anything else
chmod 644 "$PKI/leaf.key"                                    # read by the non-root user of the proxy container; dir is per-run

# 1. trust the CA. Go reads the root pool once, so restart Auth afterwards.
docker cp "$PKI/ca.pem" "$AUTH_CONTAINER:/tmp/fhr-standin-ca.pem"
docker exec -u root "$AUTH_CONTAINER" sh -c 'grep -q fhr-standin /etc/ssl/certs/ca-certificates.crt || { echo "# fhr-standin-test-ca" >> /etc/ssl/certs/ca-certificates.crt; cat /tmp/fhr-standin-ca.pem >> /etc/ssl/certs/ca-certificates.crt; }'
docker restart "$AUTH_CONTAINER" >/dev/null

# 2. the name: a container on the stack's network with the alias (no /etc/hosts edit)
docker rm -f "$PROXY_CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$PROXY_CONTAINER" --network "$NETWORK" --network-alias accounts.google.com \
  -v "$PKI:/pki:ro" -v "$HERE/tls-proxy.mjs:/app/tls-proxy.mjs:ro" -e UPSTREAM_HOST="$GATEWAY" -e UPSTREAM_PORT="${STANDIN_PORT:-54990}" \
  -e BIND=0.0.0.0 "$NODE_IMAGE" node /app/tls-proxy.mjs /pki >/dev/null
for _ in $(seq 1 30); do
  docker exec "$AUTH_CONTAINER" wget -qO- -T3 https://accounts.google.com/.well-known/openid-configuration >/dev/null 2>&1 && { echo "stand-in reachable from Auth as accounts.google.com"; exit 0; }
  sleep 1
done
echo "stand-in not reachable from the Auth container" >&2; docker logs "$PROXY_CONTAINER" >&2 || true; exit 1
