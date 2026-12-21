// STORY-062 cells 8-12: the owner hands the family to another member; the former owner becomes a caregiver. Body exactly
// {target_account_id}; the actor is the verified session. One transaction in public.transfer_ownership. Contract: section 3.3.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['target_account_id']);
  if (!body || !isUuid(body.target_account_id)) return fail(400, 'bad_request');
  const { error } = await rpc('transfer_ownership', { p_actor: userId, p_target: body.target_account_id });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
