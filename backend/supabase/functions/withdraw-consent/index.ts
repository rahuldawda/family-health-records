// STORY-101 AC1-AC9, AC14: the owner, a caregiver, or whoever recorded the consent withdraws a managed adult's or a child's consent. Body exactly
// {profile_id}; the account is the verified session. The checks, the effect and the activity entry are in public.withdraw_managed_consent.
// 200 {undo_until, delete_by, backups_gone_by} (the server's dates, OD-012). Codes only; nothing is logged.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['profile_id']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { data, error } = await rpc<{ undo_until: string; delete_by: string; backups_gone_by: string }>('withdraw_managed_consent', { p_actor: userId, p_profile_id: body.profile_id });
  if (error || !data || typeof data !== 'object') {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { undo_until: data.undo_until, delete_by: data.delete_by, backups_gone_by: data.backups_gone_by });
})));
