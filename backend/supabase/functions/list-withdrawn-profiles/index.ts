// STORY-101 (person-page banner, Undo, "Being deleted" chip): the withdrawn managed profiles the caller can still see (the owner: all; others: the ones they
// created). Body {} or {text_versions: {managed_adult, parental}}, the texts this app build shows; the account is the verified session. can_undo is true only where
// an undo by this caller would be taken now (and, with text_versions, where the build shows the current text). 200 {profiles: [{profile_id, undo_until, delete_by, backups_gone_by, can_undo}]}: ids and dates only.
import { authedPost, dbCode, fail, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, [], ['text_versions']);
  if (!body) return fail(400, 'bad_request');
  const shown = body.text_versions;
  if (shown !== undefined && (!shown || typeof shown !== 'object' || Array.isArray(shown) || !Object.keys(shown).every((k) => k === 'managed_adult' || k === 'parental'))) return fail(400, 'bad_request');
  // an app that sends the object but not a kind shows no current text of that kind: '' matches none
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const text = (kind: string) => (shown === undefined ? null : str((shown as Record<string, unknown>)[kind]));
  const { data, error } = await rpc<{ profiles: unknown[] }>('list_withdrawn_managed_profiles', { p_actor: userId, p_managed_text: text('managed_adult'), p_parental_text: text('parental') });
  if (error || !data || !Array.isArray(data.profiles)) {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  return reply(200, { profiles: data.profiles });
})));
