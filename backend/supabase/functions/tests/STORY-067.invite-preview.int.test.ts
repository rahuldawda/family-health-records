// STORY-067 AC14-AC17 and SR-32: invite-preview is pre-auth (no Authorization header), returns exactly three fields, gives one
// identical error for unknown, used and expired tokens, is rate-limited, and writes nothing.
// Contract (docs/testing/SLICE2_ACCEPTANCE.md section 5): POST {token} -> 200 {family_name, inviter_first_name, member_count};
// failure 400 {"error":"invite_unusable"} for all three bad-token cases; 429 {"error":"rate_limited"} over the limit.
// Rate-limit state lives in public.rate_limit_hits (service role only); freshFamily() clears it before each test. The limit
// value is OPEN (THREAT_MODEL proposes 20 an hour per IP, 10 an hour per token): this test only requires that a 429 appears
// within 60 calls and that the 429 carries no data.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FAMILY, counts, freshFamily, newInvite, openDb, preview, randomToken, requireEnv } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

describe('STORY-067 invite-preview', () => {
  it('STORY-067 AC14 a valid token returns exactly three fields: family name, inviter first name, member count', async () => {
    const token = await newInvite(db);
    const res = await preview(token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ family_name: FAMILY.name, inviter_first_name: FAMILY.inviterFirstName, member_count: 1 });
  });

  it('STORY-067 AC14 the response holds no member name, email, role, profile data or id', async () => {
    const text = await (await preview(await newInvite(db, { role: 'caregiver' }))).text();
    for (const leak of ['Owner', 'owner-seed', 'example.test', 'caregiver', 'role', '00000000-0000']) expect(text).not.toContain(leak);
  });

  it('STORY-067 AC14 member_count follows the family (a second member makes it 2)', async () => {
    await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'extra@example.test');
      insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a9', 'Extra Person');
      insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a9', 'Extra Person');
      insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000b1', 'member', '00000000-0000-0000-0000-0000000000c9');`);
    const body = (await (await preview(await newInvite(db))).json()) as { member_count: number };
    expect(body.member_count).toBe(2);
  });

  it('STORY-067 AC15 unknown, used and expired tokens give the same status and the same body', async () => {
    const seen: Array<[number, string]> = [];
    for (const token of [randomToken(), await newInvite(db, { used: true }), await newInvite(db, { expiresAt: `now() - interval '1 second'` })]) {
      const res = await preview(token);
      seen.push([res.status, await res.text()]);
    }
    expect(seen[0]![0]).toBe(400);
    expect(JSON.parse(seen[0]![1])).toEqual({ error: 'invite_unusable' });
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[2]).toEqual(seen[0]);
  });

  it('STORY-067 AC15 a body that is not a token gives the same generic answer, not a stack trace', async () => {
    for (const body of ['{not json', JSON.stringify({}), JSON.stringify({ token: 5 }), JSON.stringify({ token: 'short' })]) {
      const res = await fetch(`${process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'}/functions/v1/invite-preview`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      expect(res.status, body).toBe(400);
      expect(await res.json()).toEqual({ error: 'invite_unusable' });
    }
  });

  it('STORY-067 AC17 a preview writes no row and does not mark the invite used', async () => {
    const token = await newInvite(db);
    const before = await counts(db, 'sister@example.test');
    for (let i = 0; i < 3; i++) await preview(token);
    expect(await counts(db, 'sister@example.test')).toEqual(before);
    const [used] = await db.rows(`select used_at is null from public.invites`);
    expect(used).toEqual(['true']);
  });

  it('STORY-067 AC16 repeated calls get 429 with no data (rate limit)', async () => {
    const token = await newInvite(db);
    let limited: Response | undefined;
    for (let i = 0; i < 60 && !limited; i++) {
      const res = await preview(token);
      if (res.status === 429) limited = res;
      else expect(res.status).toBe(200);
    }
    expect(limited, 'no 429 within 60 calls').toBeDefined();
    const body = await limited!.text();
    expect(JSON.parse(body)).toEqual({ error: 'rate_limited' });
    // once limited, even a different valid token from the same caller gets no data while the limit holds
    const other = await preview(await newInvite(db));
    if (other.status === 429) expect(await other.json()).toEqual({ error: 'rate_limited' });
  });
});
