// STORY-088 AC1-AC3: "delete my account". Body exactly {channel: 'app' | 'web'}; the account is the verified session (no account can be named). The caller's own JWT calls
// public.request_account_deletion, which withdraws both live consents and opens one request in one call (idempotent), then the account is signed out on every device.
// 200 {requested_at, cancel_until, delete_by, backups_gone_by} (the server's dates); 409 owner_must_transfer; 409 managed_profiles_remain with the number of people; 400 bad_request. Codes only.
import { authedPost, fail, reply, strictBody } from '../_shared/authed.ts';
import { asUser } from '../_shared/storage.ts';

Deno.serve(authedPost(async (_userId, req) => {
  const token = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')![1]!;
  const body = await strictBody(req, ['channel']);
  if (!body || (body.channel !== 'app' && body.channel !== 'web')) return fail(400, 'bad_request');
  const r = await asUser<Record<string, string>>(token, 'POST', 'rpc/request_account_deletion', { p_channel: body.channel });
  if (r.code === 'owner_must_transfer') return fail(409, 'owner_must_transfer');
  if (r.code === 'managed_profiles_remain') {
    const count = Number(r.detail);
    return reply(409, { error: 'managed_profiles_remain', count: Number.isSafeInteger(count) && count >= 0 ? count : 0 });
  }
  if (r.code === 'bad_request') return fail(400, 'bad_request');
  if (r.code !== null || !r.data) return fail(500, 'server_error');
  // signed out on every device: Auth ends all sessions of this user (the refresh tokens stop working)
  const url = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '');
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (!url || !anon) return fail(500, 'server_error');
  const out = await fetch(`${url}/auth/v1/logout?scope=global`, { method: 'POST', headers: { apikey: anon, authorization: `Bearer ${token}` } });
  if (!out.ok) return fail(500, 'server_error'); // the request exists; asking again repeats the sign-out
  return reply(200, { requested_at: r.data.requested_at, cancel_until: r.data.cancel_until, delete_by: r.data.delete_by, backups_gone_by: r.data.backups_gone_by });
}));
