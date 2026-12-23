// STORY-067 AC3: turns a live claim into an account, own profile, membership and two consent records, in one database transaction
// (public.redeem_invite). The caller is whoever the session token belongs to: the token's signature is verified by Supabase Auth
// (never decoded here) and only the user id is used. The email is read from auth.users inside the transaction, the role and the family
// from the invite, and the Google subject is compared with auth.identities, never with user_metadata (users can edit that).
// Any other body field is ignored. Contract: docs/testing/SLICE2_ACCEPTANCE.md section 5.
import { dbCode, fail, isTokenShape, preflight, readJson, reply, tokenHashArg } from '../_shared/invite.ts';
import { AuthUnavailable, rpc, userIdOf } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const STATUS: Record<string, number> = {
  invite_unusable: 400,
  consent_missing: 400,
  consent_outdated: 409,   // the app shows an older privacy or family text: update it (STORY-110 AC7)
  invite_used: 409,
  already_member: 409,
  owner_exists: 409,
  handover_invalid: 409,
  deployment_full: 409,
  invite_expired: 410,
  claim_expired: 410,
  claim_mismatch: 403,
  under_18: 403,
};

const textVersion = (v: unknown): string | null => {
  const t = v && typeof v === 'object' ? (v as { text_version?: unknown }).text_version : null;
  return typeof t === 'string' && t !== '' && t.length <= 100 ? t : null;
};

Deno.serve(withErrorBoundary(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return fail(405, 'method_not_allowed');
  try {
    const bearer = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!bearer) return fail(401, 'unauthorized');
    const userId = await userIdOf(bearer);
    if (!userId) return fail(401, 'unauthorized');

    const body = await readJson(req);
    if (!body || !isTokenShape(body.token)) return fail(400, 'invite_unusable');
    const consent = body.consent as { privacy_notice?: unknown; family_visibility?: unknown } | null | undefined;
    const privacy = textVersion(consent?.privacy_notice);
    const family = textVersion(consent?.family_visibility);
    if (!privacy || !family || body.method !== 'button') return fail(400, 'consent_missing');

    const { error } = await rpc('redeem_invite', {
      p_token_hash: await tokenHashArg(body.token),
      p_account_id: userId,
      p_privacy_text_version: privacy,
      p_family_text_version: family,
      p_method: 'button',
    });
    if (error) {
      const code = dbCode(error);
      return code && code in STATUS ? fail(STATUS[code]!, code) : fail(500, 'server_error');
    }
    return reply(200, { ok: true });
  } catch (e) {
    return e instanceof AuthUnavailable ? fail(503, 'service_unavailable') : fail(500, 'server_error');
  }
}));
