// STORY-062 cells 1-7: the owner changes a member's role. Body exactly {target_account_id, role}; the actor is the verified session.
// Who may do what is decided inside public.change_member_role (one transaction, with the activity entry). Contract: section 3.3.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['target_account_id', 'role']);
  if (!body || !isUuid(body.target_account_id) || typeof body.role !== 'string') return fail(400, 'bad_request');
  const { error } = await rpc('change_member_role', { p_actor: userId, p_target: body.target_account_id, p_new_role: body.role });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
