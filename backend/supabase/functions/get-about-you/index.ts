// STORY-100 AC1, AC11: what FS-1 shows. Body exactly {}; the account is the verified session, so only the caller's own profile can be read.
// 200 {full_name, date_of_birth: 'YYYY-MM-DD' | null, confirmed}. Readable before the age gate opens, because the gate hides every profile from RLS.
import { authedPost, dbCode, fail, reply, rpc, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  if (!(await strictBody(req, []))) return fail(400, 'bad_request');
  const { data, error } = await rpc<{ full_name: string; date_of_birth: string | null; confirmed: boolean }>('get_about_you', { p_account_id: userId });
  if (error || !data) return dbCode(error) === 'not_found' ? fail(404, 'not_found') : fail(500, 'server_error');
  return reply(200, { full_name: data.full_name, date_of_birth: data.date_of_birth, confirmed: data.confirmed });
})));
