// STORY-101 AC10, AC11, AC14: within 7 days, the same people record the consent again. Body {profile_id, method, attested, text_version} and nothing else; text_version
// is the version of the words the screen showed. It may be left out only so that an older app gets consent_missing, not bad_request. The account is the
// verified session. The rules are in public.undo_managed_consent_withdrawal. 200 {ok:true}. Codes only; nothing is logged.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['profile_id', 'method', 'attested'], ['profile_id', 'method', 'attested', 'text_version']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { error } = await rpc('undo_managed_consent_withdrawal', {
    p_actor: userId,
    p_profile_id: body.profile_id,
    p_method: typeof body.method === 'string' ? body.method : null,
    p_attested: body.attested === true,
    p_text_version: typeof body.text_version === 'string' ? body.text_version : null,
  });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
