// STORY-069: the owner removes a member. Body exactly {account_id}; the actor is the verified session. Who may do it is decided inside
// public.remove_member (one transaction, with the move and the activity entry). Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-6.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['account_id']);
  if (!body || !isUuid(body.account_id)) return fail(400, 'bad_request');
  const { error } = await rpc('remove_member', { p_actor: userId, p_target: body.account_id });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
