// STORY-068 AC1, AC8: a member asks to leave. Body exactly {}; the account is the verified session. A second ask while one is pending returns the same id.
// The owner is refused (409 owner_must_transfer) until ownership is transferred. Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-5.
import { authedPost, dbCode, fail, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  if (!(await strictBody(req, []))) return fail(400, 'bad_request');
  const { data, error } = await rpc<string>('request_leave', { p_actor: userId });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { request_id: data });
})));
