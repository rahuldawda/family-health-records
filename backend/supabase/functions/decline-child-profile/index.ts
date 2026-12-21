// STORY-092 AC7-AC9: the owner declines a child profile that a caregiver added. Body exactly {profile_id}; the account is the verified session.
// The owner check, the cross-group 404 and the "is it a child" check are in public.decline_child_profile. 200 {ok:true}. Codes only.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['profile_id']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { error } = await rpc('decline_child_profile', { p_actor: userId, p_profile_id: body.profile_id });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
