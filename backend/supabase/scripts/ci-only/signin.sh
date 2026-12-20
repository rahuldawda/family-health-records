#!/usr/bin/env bash
# CI-only (see guard.sh). One signInWithIdToken call, provider google, with a stand-in token.
# usage: signin.sh <email> <nonce-claim-in-token | -> <nonce-sent-to-auth | -> [extra mint json, e.g. '"aud":"x"']
# "-" means absent. Real contract: the token carries sha256hex(nonce); the client sends the raw nonce to Auth.
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/guard.sh"
KEY=${SUPABASE_PUBLISHABLE_KEY:?}; API=${SUPABASE_URL:-http://127.0.0.1:54321}; STANDIN=${STANDIN_URL:-http://127.0.0.1:54990}
mint="{\"email\":\"$1\",\"name\":\"Test Person\""
[ "$2" != "-" ] && mint="$mint,\"nonce\":\"$2\""
[ -n "${4:-}" ] && mint="$mint,$4"
tok=$(curl -s -XPOST "$STANDIN/mint" -H 'content-type: application/json' -d "$mint}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id_token"])')
body="{\"provider\":\"google\",\"id_token\":\"$tok\""
[ "$3" != "-" ] && body="$body,\"nonce\":\"$3\""
curl -s -i -XPOST "$API/auth/v1/token?grant_type=id_token" -H "apikey: $KEY" -H 'content-type: application/json' -d "$body}" | sed -n '1p;/^{/p' | cut -c1-300
