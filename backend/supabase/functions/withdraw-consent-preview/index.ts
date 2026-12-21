// STORY-101 AC9: what a withdrawal would say, for the confirm screen. Body exactly {profile_id}; the account is the verified session. Same authorisation as
// withdraw-consent (public.withdraw_managed_consent_preview), changes nothing. 200 {undo_until, delete_by, backups_gone_by, has_open_invite}. Codes only.
import { authedPost, dbCode, fail, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['profile_id']);
  if (!body || !isUuid(body.profile_id)) return fail(400, 'bad_request');
  const { data, error } = await rpc<Record<string, unknown>>('withdraw_managed_consent_preview', { p_actor: userId, p_profile_id: body.profile_id });
  if (error || !data || typeof data !== 'object') {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { undo_until: data.undo_until, delete_by: data.delete_by, backups_gone_by: data.backups_gone_by, has_open_invite: data.has_open_invite === true });
})));
