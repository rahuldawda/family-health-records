// STORY-100 AC3-AC5, AC8: FS-1 "About you". Body exactly {full_name, date_of_birth ('YYYY-MM-DD')}; the account is the verified session.
// 200 {status:'saved'}; under 18 in Asia/Kolkata is 403 {error:'under_18'}, answered only after everything about the person is deleted. The order (STORY-098
// AC8): the refusal is claimed and committed, the marker is written to the backups bucket, the rows go. If a step fails the answer is an error, never
// under_18; the claim stands, and another try or the nightly job finishes it. Errors are codes only. Neither the name nor the date is logged or echoed.
import { authedPost, dbCode, fail, isoDate, reply, rpc, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';
import { tombstoneFor } from '../_shared/deletions.ts';
import { putTombstone } from '../_shared/storage.ts';

const STATUS: Record<string, number> = { not_found: 404, invalid_name: 400, invalid_date: 400, already_saved: 409 };

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['full_name', 'date_of_birth']);
  if (!body) return fail(400, 'bad_request');
  // A malformed date goes to the database as null: it checks the name first, so the first problem wins (invalid_name before invalid_date).
  const { data, error } = await rpc<string>('about_you_step', {
    p_account_id: userId,
    p_full_name: typeof body.full_name === 'string' ? body.full_name : null,
    p_date_of_birth: isoDate(body.date_of_birth),
  });
  if (error) {
    const code = dbCode(error);
    return code && code in STATUS ? fail(STATUS[code]!, code) : fail(500, 'server_error');
  }
  if (data === 'saved') return reply(200, { status: 'saved' });
  if (data === 'under_18') {
    const marker = tombstoneFor(userId, new Date(), 'refused');
    if (!(await putTombstone(marker.key, marker.body))) return fail(500, 'server_error');
    const done = await rpc<boolean>('complete_refusal', { p_account_id: userId });
    if (done.error) return fail(500, 'server_error');
    return fail(403, 'under_18');
  }
  return fail(500, 'server_error');
})));
