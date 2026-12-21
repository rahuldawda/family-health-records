// STORY-068 (FS-9 "Cancel request"): the requester withdraws their own pending leave request. Body exactly {}; the account is the verified session.
// 200 {ok: true}; 409 not_pending when there is none; 401 without a session; 400 for any other body.
import { authedPost, dbCode, fail, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  if (!(await strictBody(req, []))) return fail(400, 'bad_request');
  const { error } = await rpc('cancel_leave', { p_actor: userId });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { ok: true });
})));
