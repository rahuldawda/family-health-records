// STORY-100 AC3-AC5, AC8: FS-1 "About you". Body exactly {full_name, date_of_birth ('YYYY-MM-DD')}; the account is the verified session.
// 200 {status:'saved'}; under 18 in Asia/Kolkata is 403 {error:'under_18'} and public.save_about_you has already deleted everything about the
// person (the answer arrives after the deletion). Errors are codes only. Neither the name nor the date is logged or echoed.
import { authedPost, dbCode, fail, isoDate, reply, rpc, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const STATUS: Record<string, number> = { not_found: 404, invalid_name: 400, invalid_date: 400, already_saved: 409 };

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['full_name', 'date_of_birth']);
  if (!body) return fail(400, 'bad_request');
  // A malformed date goes to the database as null: it checks the name first, so the first problem wins (invalid_name before invalid_date).
  const { data, error } = await rpc<string>('save_about_you', {
    p_account_id: userId,
    p_full_name: typeof body.full_name === 'string' ? body.full_name : null,
    p_date_of_birth: isoDate(body.date_of_birth),
  });
  if (error) {
    const code = dbCode(error);
    return code && code in STATUS ? fail(STATUS[code]!, code) : fail(500, 'server_error');
  }
  if (data === 'saved') return reply(200, { status: 'saved' });
  if (data === 'under_18') return fail(403, 'under_18');
  return fail(500, 'server_error');
})));
