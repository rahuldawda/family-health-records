// STORY-066 AC1, AC4, AC7, cells 8-14: the owner makes an invite link. Body {group_id, role, confirmed_adult, claim_profile_id?}, nothing else.
// The token is 256 random bits made here; only its SHA-256 goes to the database, and neither the token, the hash nor the link is logged.
// The link is `${WEB_ORIGIN}/join#t=<43 base64url characters>`: the token sits in the fragment, which browsers never send to a server.
// Who may invite, which roles and the 18-or-older confirmation are decided in public.create_invite. Contract: section 3.4.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { handoverEmailHmac, tokenHashArg } from '../_shared/invite.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const base64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['group_id', 'role'], ['group_id', 'role', 'confirmed_adult', 'claim_profile_id', 'handover_email']);
  if (!body || !isUuid(body.group_id) || typeof body.role !== 'string') return fail(400, 'bad_request');
  const claim = body.claim_profile_id;
  if (claim !== undefined && claim !== null && !isUuid(claim)) return fail(400, 'bad_request');
  const confirmed = body.confirmed_adult;
  if (confirmed !== undefined && confirmed !== null && typeof confirmed !== 'boolean') return fail(400, 'bad_request');

  // R13: a handover invite is bound to the email of the person it is for (only a keyed hash is kept); an ordinary invite takes no email
  const typedEmail = body.handover_email;
  let emailHmac: string | null = null;
  if (claim) {
    if (typeof typedEmail !== 'string' || !/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{1,63}$/.test(typedEmail.trim()) || typedEmail.trim().length > 254) return fail(400, 'invalid_email');
    try { emailHmac = await handoverEmailHmac(typedEmail); } catch { return fail(503, 'service_unavailable'); }
  } else if (typedEmail !== undefined && typedEmail !== null) {
    return fail(400, 'invalid_email');
  }

  // fail closed before anything is written: a link needs the origin
  const origin = (Deno.env.get('WEB_ORIGIN') ?? '').replace(/\/+$/, '');
  if (!origin) return fail(500, 'server_error');

  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const now = new Date();
  const { data, error } = await rpc<string>(emailHmac ? 'create_handover_invite' : 'create_invite', {
    p_actor: userId,
    p_group_id: body.group_id,
    p_token_hash: await tokenHashArg(token),
    p_role: body.role,
    p_adult_confirmed: confirmed === true,
    p_claim_profile_id: claim ?? null,
    ...(emailHmac ? { p_email_hmac: emailHmac } : {}),
    p_now: now.toISOString(),
  });
  if (error || typeof data !== 'string') {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  const res = reply(200, {
    invite_id: data,
    link: `${origin}/join#t=${token}`,
    expires_at: new Date(now.getTime() + SEVEN_DAYS_MS).toISOString(),
    role: body.role,
  });
  // the body holds the bearer secret (the link): no cache, anywhere (security review L6)
  res.headers.set('cache-control', 'no-store');
  return res;
})));
