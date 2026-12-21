// STORY-067 AC14-AC17: the three facts a person sees before they consent (family name, inviter first name, member count).
// No authentication, so it is rate limited per address and per token, answers one generic error for an unknown, used or expired
// token and for a malformed body, and writes nothing but a counter. Contract: docs/testing/SLICE2_ACCEPTANCE.md section 5.
import { clientAddress, failFromError, fail, isTokenShape, preflight, readJson, reply, tokenHashArg, withinLimit } from '../_shared/invite.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

// Owner decision 20 Dec 2026 (OD-025): 30 an hour per address, as for prepare-invite (shared Wi-Fi and carrier addresses); the per-token
// limit stays the guard against enumeration of one invite.
const PER_ADDRESS_PER_HOUR = 30;
const PER_TOKEN_PER_HOUR = 10;

Deno.serve(withErrorBoundary(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');
  try {
    if (!(await withinLimit('preview:ip', clientAddress(req), PER_ADDRESS_PER_HOUR))) return fail(429, 'rate_limited');
    const token = (await readJson(req))?.token;
    if (!isTokenShape(token)) return fail(400, 'invite_unusable');
    const hash = await tokenHashArg(token);
    if (!(await withinLimit('preview:token', hash, PER_TOKEN_PER_HOUR))) return fail(429, 'rate_limited');
    const { data, error } = await rpc('invite_preview', { p_token_hash: hash });
    if (error) return fail(500, 'server_error');
    if (!data) return fail(400, 'invite_unusable');
    return reply(200, data);
  } catch (e) {
    return failFromError(e);
  }
}));
