// STORY-068 AC2, AC3, AC7, AC9: the owner approves or declines a leave request. Body exactly {request_id, approve: boolean}; the actor is the verified session.
// Who may decide, and the whole move, are inside public.decide_leave (one transaction). Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-5.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['request_id', 'approve']);
  if (!body || !isUuid(body.request_id) || typeof body.approve !== 'boolean') return fail(400, 'bad_request');
  const { data, error } = await rpc<{ status: string }>('decide_leave', { p_actor: userId, p_request_id: body.request_id, p_approve: body.approve });
  if (error) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { status: data?.status });
})));
