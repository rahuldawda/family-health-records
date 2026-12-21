// STORY-067 AC2: after the person has consented and Google has given the app an ID token (before any Supabase session exists),
// this function checks the invite and writes the one 10-minute claim the Before User Created hook will look for.
// Order (security review M1): rate limit, body shape, ID token (signature, iss, aud, exp, email_verified, nonce), and only then the
// invite state, so a caller without a real Google identity learns nothing about an invite. The claim stores the token's `sub`.
// Contract: docs/testing/SLICE2_ACCEPTANCE.md section 5. No token, nonce or address is logged.
import { GOOGLE_JWKS_URL, verifyGoogleIdToken } from '../_shared/id-token.ts';
import { clientAddress, failFromError, dbCode, fail, handoverEmailHmac, isTokenShape, preflight, readJson, reply, tokenHashArg, withinLimit } from '../_shared/invite.ts';
import { isAllowedJwksOverride } from '../_shared/oidc-override.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

// Owner decision 20 Dec 2026 (OD-025): 30 an hour per address, because relatives often share one Wi-Fi or a mobile carrier's shared
// address (CGNAT); the per-subject limit is the abuse control.
const PER_ADDRESS_PER_HOUR = 30;
const PER_SUBJECT_PER_HOUR = 10;
const STATUS: Record<string, number> = { invite_unusable: 400, invite_used: 409, invite_expired: 410 };

/** Google's keys, unless the CI-only override is set AND passes the guard (loopback, private address or host.docker.internal, http only). */
function jwksUrl(): string {
  const override = Deno.env.get('FHR_TEST_OIDC_JWKS_URL');
  return override && isAllowedJwksOverride(override) ? override : GOOGLE_JWKS_URL;
}

Deno.serve(withErrorBoundary(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');
  try {
    if (!(await withinLimit('prepare:ip', clientAddress(req), PER_ADDRESS_PER_HOUR))) return fail(429, 'rate_limited');

    const body = await readJson(req);
    if (!body || !isTokenShape(body.token) || typeof body.google_id_token !== 'string') return fail(400, 'invite_unusable');
    const nonce = typeof body.nonce === 'string' ? body.nonce : '';

    const verified = await verifyGoogleIdToken(body.google_id_token, {
      audience: Deno.env.get('GOOGLE_WEB_CLIENT_ID') ?? '',
      rawNonce: nonce,
      jwksUrl: jwksUrl(),
    });
    if (!verified.ok) return fail(401, 'id_token_invalid');
    const { sub, email, name } = verified.token;

    if (!(await withinLimit('prepare:sub', sub, PER_SUBJECT_PER_HOUR))) return fail(429, 'rate_limited');

    // R13: a handover invite is for one email. A different verified email is answered exactly like an unusable invite and nothing is written.
    const match = await rpc<boolean>('invite_email_matches', { p_token_hash: await tokenHashArg(body.token), p_email_hmac: await handoverEmailHmac(email) });
    if (match.error) return fail(500, 'server_error');
    if (match.data !== true) return fail(400, 'invite_unusable');

    const { error } = await rpc('prepare_invite_claim', {
      p_token_hash: await tokenHashArg(body.token),
      p_email: email,
      p_display_name: name,
      p_google_sub: sub,
    });
    if (error) {
      const code = dbCode(error);
      return code && code in STATUS ? fail(STATUS[code]!, code) : fail(500, 'server_error');
    }
    return reply(200, { ok: true });
  } catch (e) {
    return failFromError(e);
  }
}));
