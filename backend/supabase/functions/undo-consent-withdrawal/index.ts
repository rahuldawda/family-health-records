// STORY-101 AC10, AC11, AC14: within 7 days, the same people record the consent again. Body exactly {profile_id, method, attested}; the account is the
// verified session. The rules are in public.undo_managed_consent_withdrawal. 200 {ok:true}. Codes only; nothing is logged.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['profile_id', 'method', 'attested']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { error } = await rpc('undo_managed_consent_withdrawal', {
    p_actor: userId,
    p_profile_id: body.profile_id,
    p_method: typeof body.method === 'string' ? body.method : null,
    p_attested: body.attested === true,
  });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
