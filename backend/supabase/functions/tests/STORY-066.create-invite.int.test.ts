// STORY-066 AC1, AC4-AC7 and cells 8-14 through the real Edge Functions (docs/testing/SLICE3_ACCEPTANCE.md sections 3.4 and 5).
//   POST create-invite {group_id, role, confirmed_adult: true} (+ claim_profile_id, STORY-065)
//        -> 200 {invite_id, link, expires_at, role}; link = `${WEB_ORIGIN}/join#t=<43 base64url characters>`
//   POST list-invites {group_id} -> 200 {invites: [{id, role, for_name, expires_at, status}]}, status 'open' | 'refused_under_18'
// Bearer access token required (401 {error:'unauthorized'}). Errors are {error: <code>}: 403 forbidden, 404 not_found, 400 invalid_role,
// adult_not_confirmed, bad_request. The raw token appears only in the response to the owner; the database holds its SHA-256. The functions read
// WEB_ORIGIN from their environment; this test reads the same variable and throws if it is unset.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openDb, preview, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { PEOPLE, buildWorld, call, joinWithToken, restoreWorld, type Actor, type World } from './helpers/slice3.ts';

const origin = process.env.WEB_ORIGIN ?? '';
let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
beforeAll(async () => { requireEnv(); if (!origin) throw new Error('WEB_ORIGIN must be set to the origin the functions put in invite links'); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); }, 120_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await restoreWorld(db, w); });

const create = (who: Pick<Actor, 'accessToken'> | null, body: Record<string, unknown>) => call('create-invite', who, { group_id: w.g1, confirmed_adult: true, ...body });
const list = (who: Pick<Actor, 'accessToken'> | null, groupId = w.g1) => call('list-invites', who, { group_id: groupId });
const invites = async () => db.rows(`select count(*) from public.invites where used_at is null`).then((r) => Number(r[0]![0]));
const tokenOf = (link: string) => new RegExp(`^${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/join#t=([A-Za-z0-9_-]{43})$`).exec(link)?.[1];

describe('STORY-066 AC1 create an invite', () => {
  it('STORY-066 AC1 / cell 8 the owner gets a link for each of the three roles: origin, /join, token in the fragment only, 43 base64url characters', async () => {
    for (const role of ['member', 'caregiver', 'viewer']) {
      const res = await create(w.O, { role });
      expect(res.status, role).toBe(200);
      const body = (await res.json()) as { invite_id: string; link: string; expires_at: string; role: string };
      expect(Object.keys(body).sort()).toEqual(['expires_at', 'invite_id', 'link', 'role']);
      expect(body.role).toBe(role);
      expect(tokenOf(body.link), `link shape: ${body.link.replace(/t=.*/, 't=<token>')}`).toBeTruthy();
      expect(body.link).not.toContain('?');
      expect(new URL(body.link).search).toBe('');
      expect(Math.abs(new Date(body.expires_at).getTime() - (Date.now() + 7 * 86_400_000))).toBeLessThan(120_000);
    }
  });

  it('STORY-066 AC1 the database holds only the SHA-256 of the token, with role, group, creator and a 7-day expiry, unused', async () => {
    const body = (await (await create(w.O, { role: 'member' })).json()) as { invite_id: string; link: string };
    const token = tokenOf(body.link)!;
    const [row] = await db.rows(`select encode(token_hash, 'hex'), role, group_id, created_by, used_at is null, claim_profile_id is null, extract(epoch from (expires_at - now()))::int, id from public.invites where id = '${body.invite_id}'`);
    expect(row![0]).toBe(createHash('sha256').update(token, 'utf8').digest('hex'));
    expect(row!.slice(1, 6)).toEqual(['member', w.g1, w.O.userId, 'true', 'true']);
    expect(Number(row![6])).toBeGreaterThan(7 * 86400 - 120);
    expect(Number(row![6])).toBeLessThanOrEqual(7 * 86400);
    const dump = await db.rows(`select i::text from public.invites i where id = '${body.invite_id}'`);
    expect(dump[0]![0]).not.toContain(token);
    const logDump = await db.rows(`select a::text from public.activity_log a`);
    expect(logDump.map((r) => r[0]).join(' ')).not.toContain(token);
  });

  it('STORY-066 AC1 every call makes a new, unguessable token', async () => {
    const a = tokenOf(((await (await create(w.O, { role: 'member' })).json()) as { link: string }).link);
    const b = tokenOf(((await (await create(w.O, { role: 'member' })).json()) as { link: string }).link);
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    expect(a).not.toBe(b);
  });

  it('STORY-066 AC1 the link works end to end: invite-preview knows it, and a new person can join through it with the chosen role', async () => {
    const body = (await (await create(w.O, { role: 'viewer' })).json()) as { link: string };
    const token = tokenOf(body.link)!;
    const pv = await preview(token);
    expect(pv.status).toBe(200);
    expect(Object.keys((await pv.json()) as object).sort()).toEqual(['family_name', 'inviter_first_name', 'member_count']);
    try {
      const nina = await joinWithToken(PEOPLE.newbie, token, w.g1);
      expect(await db.rows(`select role, group_id from public.memberships where account_id = '${nina.userId}'`)).toEqual([['viewer', w.g1]]);
    } finally {
      await db.exec(`delete from public.profiles where full_name = '${PEOPLE.newbie.name}'; delete from auth.users where email = '${PEOPLE.newbie.email}'`);
    }
  });

  it('STORY-066 AC4 an owner invite is refused, no row is written; so is an unknown or missing role', async () => {
    const before = await invites();
    for (const role of ['owner', 'admin', '', 7, null]) {
      const res = await create(w.O, { role });
      expect([400], String(role)).toContain(res.status);
      expect(['invalid_role', 'bad_request'], String(role)).toContain(((await res.json()) as { error: string }).error);
    }
    const owner = await create(w.O, { role: 'owner' });
    expect(await owner.json()).toEqual({ error: 'invalid_role' });
    expect(await invites()).toBe(before);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
  });

  it('STORY-066 AC7 the server refuses a create request without the confirmation that the person is 18 or older, and writes nothing', async () => {
    const before = await invites();
    for (const body of [{ confirmed_adult: false }, { confirmed_adult: undefined }, { confirmed_adult: null }]) {
      const res = await call('create-invite', w.O, { group_id: w.g1, role: 'member', ...body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json()).toEqual({ error: 'adult_not_confirmed' });
    }
    const res = await call('create-invite', w.O, { group_id: w.g1, role: 'member' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'adult_not_confirmed' });
    const s = await call('create-invite', w.O, { group_id: w.g1, role: 'member', confirmed_adult: 'true' });
    expect(s.status).toBe(400);
    expect(await invites()).toBe(before);
  });

  it('STORY-066 AC7 the record that the owner confirmed is kept on the invite', async () => {
    const body = (await (await create(w.O, { role: 'member' })).json()) as { invite_id: string };
    expect(await db.rows(`select adult_confirmed_at is not null from public.invites where id = '${body.invite_id}'`)).toEqual([['true']]);
  });

  it('STORY-066 the request takes exactly group_id, role, confirmed_adult and the optional claim_profile_id: anything else is 400 bad_request', async () => {
    const before = await invites();
    for (const extra of [{ created_by: w.C.userId }, { expires_at: '2030-01-01T00:00:00Z' }, { token: 'a'.repeat(43) }, { used_at: '2026-01-01T00:00:00Z' }]) {
      const res = await create(w.O, { role: 'member', ...extra });
      expect(res.status, JSON.stringify(Object.keys(extra))).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_request' });
    }
    expect((await call('create-invite', w.O, 'not json')).status).toBe(400);
    expect((await call('create-invite', w.O, { group_id: 'nope', role: 'member', confirmed_adult: true })).status).toBe(400);
    expect(await invites()).toBe(before);
  });
});

describe('STORY-066 matrix cells 8-14', () => {
  it('STORY-066 cells 9-11 caregiver, member and viewer get 403 forbidden and no invite row exists', async () => {
    const before = await invites();
    for (const who of [w.C, w.M, w.V]) {
      for (const role of ['member', 'owner']) {
        const res = await create(who, { role });
        expect(res.status, `${who.name} ${role}`).toBe(403);
        expect(await res.json()).toEqual({ error: 'forbidden' });
      }
    }
    expect(await invites()).toBe(before);
    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);
  });

  it('STORY-066 cell 12 cross-group is 404 not_found for every role in both directions, with no row', async () => {
    const before = await invites();
    for (const who of [w.O, w.C, w.M, w.V]) {
      const res = await call('create-invite', who, { group_id: w.g2, role: 'member', confirmed_adult: true });
      expect(res.status, who.name).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
    const rev = await call('create-invite', w.O2, { group_id: w.g1, role: 'member', confirmed_adult: true });
    expect(rev.status).toBe(404);
    const none = await call('create-invite', w.O, { group_id: '00000000-0000-0000-0000-0000000000f8', role: 'member', confirmed_adult: true });
    expect(none.status).toBe(404);
    expect(await invites()).toBe(before);
  });

  it('STORY-066 no, garbage or publishable-key-only bearer is 401 unauthorized and writes nothing', async () => {
    const before = await invites();
    for (const who of [null, { accessToken: 'garbage' }, { accessToken: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'x' }]) {
      const res = await create(who, { role: 'member' });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
      expect((await list(who)).status).toBe(401);
    }
    expect(await invites()).toBe(before);
  });

  it('STORY-066 cell 13 / AC5 only the owner lists invites: open ones with role, who for and expiry; never a token, hash or link', async () => {
    const [x] = await db.rows(`select id from public.profiles where group_id = '${w.g1}' limit 1`);
    const mem = (await (await create(w.O, { role: 'member' })).json()) as { invite_id: string; link: string };
    const vw = (await (await create(w.O, { role: 'viewer' })).json()) as { invite_id: string; link: string };
    await db.exec(`insert into public.invites (id, group_id, token_hash, role, created_by, expires_at, used_at) values ('00000000-0000-0000-0000-0000000000d3', '${w.g1}', sha256(convert_to('used-one', 'UTF8')), 'member', '${w.O.userId}', now() + interval '3 days', now());
      insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values ('00000000-0000-0000-0000-0000000000d4', '${w.g1}', sha256(convert_to('expired-one', 'UTF8')), 'member', '${w.O.userId}', now() - interval '1 day');
      insert into public.invites (id, group_id, token_hash, role, created_by, expires_at, used_at, refused_reason) values ('00000000-0000-0000-0000-0000000000d5', '${w.g1}', sha256(convert_to('young-one', 'UTF8')), 'member', '${w.O.userId}', now() + interval '3 days', now(), 'under_18')`);
    void x;
    const res = await list(w.O);
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text) as { invites: Array<Record<string, unknown>> };
    expect(Object.keys(body)).toEqual(['invites']);
    expect(body.invites.map((i) => i.id).sort()).toEqual([mem.invite_id, vw.invite_id, '00000000-0000-0000-0000-0000000000d5'].sort());
    for (const i of body.invites) expect(Object.keys(i).sort()).toEqual(['expires_at', 'for_name', 'id', 'role', 'status']);
    expect(body.invites.find((i) => i.id === mem.invite_id)).toMatchObject({ role: 'member', for_name: null, status: 'open' });
    expect(body.invites.find((i) => i.id === '00000000-0000-0000-0000-0000000000d5')).toMatchObject({ status: 'refused_under_18' });
    for (const secret of [mem.link, vw.link, tokenOfLink(mem.link), tokenOfLink(vw.link)]) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/token|hash|link|created_by/i);
    for (const who of [w.C, w.M, w.V]) {
      const denied = await list(who);
      expect(denied.status, who.name).toBe(403);
      expect(await denied.json()).toEqual({ error: 'forbidden' });
    }
    expect((await list(w.O, w.g2)).status).toBe(404);
    expect((await list(w.O2, w.g1)).status).toBe(404);
  });

  it('STORY-066 cell 13 an empty list is {"invites":[]}', async () => {
    const res = await list(w.O);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ invites: [] });
  });

  it('STORY-066 cell 14 / STORY-070 AC12 each created invite writes one invite entry: actor, group, invite id, nothing else', async () => {
    const a = (await (await create(w.O, { role: 'member' })).json()) as { invite_id: string };
    const b = (await (await create(w.O, { role: 'viewer' })).json()) as { invite_id: string };
    const rows = await db.rows(`select action, actor_account_id, group_id, invite_id, target_account_id, profile_id, document_id, old_role, new_role from public.activity_log order by invite_id`);
    expect(rows.map((r) => r.join(','))).toEqual([a.invite_id, b.invite_id].sort().map((id) => ['invite', w.O.userId, w.g1, id, '', '', '', '', ''].join(',')));
  });

  it('STORY-066 AC6 / STORY-067 AC13 no token, token hash, link, email or name appears in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const startAt = readFileSync(logFile, 'utf8').length;
    const made = (await (await create(w.O, { role: 'member' })).json()) as { link: string; invite_id: string };
    await create(w.C, { role: 'member' });
    await create(w.O, { role: 'owner' });
    await create(w.O, { role: 'member', confirmed_adult: false });
    await list(w.O);
    await list(w.M);
    await new Promise((r) => setTimeout(r, 1500));
    const text = readFileSync(logFile, 'utf8').slice(startAt);
    expect(text.length, 'the functions produced no log output: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    const token = tokenOfLink(made.link);
    expect(text.includes(token), 'invite token in logs').toBe(false);
    expect(text.includes(made.link), 'invite link in logs').toBe(false);
    expect(text.toLowerCase().includes(createHash('sha256').update(token, 'utf8').digest('hex')), 'token hash in logs').toBe(false);
    expect(text.toLowerCase().includes(createHash('sha256').update(token, 'utf8').digest('base64url').toLowerCase()), 'token hash (base64url) in logs').toBe(false);
    for (const a of [w.O, w.C, w.M]) for (const secret of [a.email, a.name, a.accessToken]) expect(text.includes(secret), `a value of ${a.name} in logs`).toBe(false);
  });
});

function tokenOfLink(link: string): string {
  return link.split('#t=')[1] ?? '';
}
