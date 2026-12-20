// STORY-100 AC3-AC5, AC8: FS-1 "About you". Body exactly {full_name, date_of_birth ('YYYY-MM-DD')}; the account is the verified session.
// 200 {status:'saved'}; under 18 in Asia/Kolkata is 403 {error:'under_18'} and public.save_about_you has already deleted everything about the
// person (the answer arrives after the deletion). Errors are codes only. Neither the name nor the date is logged or echoed.
import { authedPost, dbCode, fail, reply, rpc, strictBody } from '../_shared/authed.ts';

const STATUS: Record<string, number> = { not_found: 404, invalid_name: 400, invalid_date: 400, already_saved: 409 };

/** A real calendar date in strict YYYY-MM-DD form (31 February is not one), else null. */
function isoDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? v : null;
}

Deno.serve(authedPost(async (userId, req) => {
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
}));
