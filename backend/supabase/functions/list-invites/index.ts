// STORY-066 AC5, cell 13: the owner's list of open invites, read through public.list_open_invites because clients have no privilege on
// `invites`. Body exactly {group_id}. The answer never holds a token, a hash or a link. Contract: section 3.4.
import { authedPost, DB_STATUS, dbCode, fail, isUuid, reply, rpc, strictBody } from '../_shared/authed.ts';

Deno.serve(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['group_id']);
  if (!body || !isUuid(body.group_id)) return fail(400, 'bad_request');
  const { data, error } = await rpc<unknown[]>('list_open_invites', { p_actor: userId, p_group_id: body.group_id });
  if (error || !Array.isArray(data)) {
    const code = dbCode(error);
    return code && code in DB_STATUS ? fail(DB_STATUS[code]!, code) : fail(500, 'server_error');
  }
  return reply(200, { invites: data });
}));
