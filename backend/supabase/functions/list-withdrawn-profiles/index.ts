// STORY-101 (person-page banner, Undo, "Being deleted" chip): the withdrawn managed profiles the caller can still see (the owner: all; others: the ones they
// created). Body exactly {}; the account is the verified session. 200 {profiles: [{profile_id, undo_until, delete_by, backups_gone_by, can_undo}]}: ids and dates only.
import { authedPost, dbCode, fail, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, []);
  if (!body) return fail(400, 'bad_request');
  const { data, error } = await rpc<{ profiles: unknown[] }>('list_withdrawn_managed_profiles', { p_actor: userId });
  if (error || !data || !Array.isArray(data.profiles)) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { profiles: data.profiles });
})));
