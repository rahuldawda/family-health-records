// STORY-101 AC9 and AC10: the two read functions the screens need, through the real Edge Functions (docs/testing/SLICE4_ACCEPTANCE.md section S4-4).
//   POST withdraw-consent-preview {profile_id} -> 200 {undo_until, delete_by, backups_gone_by, has_open_invite}: what a withdrawal made NOW would answer (t = the server's now),
//        and whether a handover invite is open for the profile. Changes nothing, writes nothing, for the same people who may withdraw. Same codes as withdraw-consent.
//   POST list-withdrawn-profiles {} -> 200 {profiles: [{profile_id, undo_until, delete_by, backups_gone_by, can_undo}]}: the withdrawn profiles the caller may still see,
//        which is the owner and the profile's creator only; can_undo is true until t + 7 days. Ids and dates only: no name, age or relationship.
// Needs `supabase start`, `supabase functions serve` and the stand-in provider (CI job `functions`).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { addMember, buildWorld, call, confirmAdult, restoreWorld, type Actor, type World } from './helpers/slice3.ts';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
let c2: Actor;
beforeAll(async () => {
  requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db);
  c2 = await addMember(db, { groupId: w.g1, owner: w.O }, { email: 'cara.reader@example.test', name: 'Cara Reader', sub: 'slice4-sub-cara-reader' }, 'caregiver');
  await confirmAdult(db, c2);
}, 180_000);
afterAll(async () => { await db?.close(); });
afterEach(async () => {
  await db.exec(`delete from public.consent_records where subject_profile_id in (select id from public.profiles where full_name like 'Preview %'); delete from public.invites where claim_profile_id in (select id from public.profiles where full_name like 'Preview %'); delete from public.profiles where full_name like 'Preview %'`);
  await restoreWorld(db, w);
});

const DAY = 86_400_000;
const adult = async (name = 'Preview Nani', by: Actor = w.C) => {
  const id = (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', '${name}', '1950-03-12', '${by.userId}', 'parent') returning id`))[0]![0]!;
  await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${by.userId}', '${id}', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral')`);
  return id;
};
const preview = (who: Pick<Actor, 'accessToken'> | null, profile: unknown) => call('withdraw-consent-preview', who, { profile_id: profile });
const withdraw = (who: Pick<Actor, 'accessToken'>, profile: string) => call('withdraw-consent', who, { profile_id: profile });
const list = (who: Pick<Actor, 'accessToken'> | null) => call('list-withdrawn-profiles', who, {});
const listed = async (who: Pick<Actor, 'accessToken'>) => ((await (await list(who)).json()) as { profiles: Array<Record<string, unknown>> }).profiles;
const counts = async () => (await db.rows(`select (select count(*) from public.consent_records where withdrawn_at is not null), (select count(*) from public.consent_records), (select count(*) from public.activity_log), (select count(*) from public.invites)`))[0]!.join('|');

describe('STORY-101 AC9 the preview', () => {
  it('STORY-101 AC9 the owner, a caregiver and a second caregiver get the three dates of a withdrawal made now (t + 7, 23, 30 days) and has_open_invite false', async () => {
    const x = await adult();
    for (const who of [w.O, w.C, c2]) {
      const before = Date.now();
      const res = await preview(who, x);
      expect(res.status, who.name).toBe(200);
      const b = (await res.json()) as Record<string, unknown>;
      expect(Object.keys(b).sort()).toEqual(['backups_gone_by', 'delete_by', 'has_open_invite', 'undo_until']);
      expect(b.has_open_invite).toBe(false);
      for (const [key, days] of [['undo_until', 7], ['delete_by', 23], ['backups_gone_by', 30]] as const) {
        const t = Date.parse(String(b[key])) - days * DAY;
        expect(Number.isNaN(t), key).toBe(false);
        expect(t, `${key} is computed from the server's now`).toBeGreaterThan(before - 60_000);
        expect(t).toBeLessThan(Date.now() + 60_000);
      }
    }
  });

  it('STORY-101 AC8 AC9 has_open_invite is true while a handover invite for the profile is open, and false for an invite meant for someone else', async () => {
    const x = await adult();
    const other = await adult('Preview Other');
    const inv = await call('create-invite', w.O, { group_id: w.g1, role: 'member', confirmed_adult: true, claim_profile_id: x, handover_email: 'preview-handover@example.test' });
    expect(inv.status).toBe(200);
    expect(((await (await preview(w.O, x)).json()) as { has_open_invite: boolean }).has_open_invite).toBe(true);
    expect(((await (await preview(w.O, other)).json()) as { has_open_invite: boolean }).has_open_invite).toBe(false);
  });

  it('STORY-101 AC9 it changes nothing: no consent record, entry or invite is written, changed or removed, however often it is called', async () => {
    const x = await adult();
    await call('create-invite', w.O, { group_id: w.g1, role: 'member', confirmed_adult: true, claim_profile_id: x, handover_email: 'preview-handover2@example.test' });
    const before = await counts();
    for (let i = 0; i < 3; i++) await preview(w.O, x);
    expect(await counts()).toBe(before);
    expect(await db.rows(`select count(*) from public.consent_records where subject_profile_id = '${x}' and withdrawn_at is not null`)).toEqual([['0']]);
  });

  it('STORY-101 AC4 the same refusals as the withdrawal: a member or viewer who recorded nothing 403, another family 404, a profile with a login or a waiting child 400, no token 401, bad id 400', async () => {
    const x = await adult();
    for (const who of [w.M, w.V]) { const r = await preview(who, x); expect(r.status, who.name).toBe(403); expect(await r.json()).toEqual({ error: 'forbidden' }); }
    const other = await preview(w.O2, x);
    expect(other.status).toBe(404);
    expect(await other.json()).toEqual({ error: 'not_found' });
    expect((await preview(w.O, '00000000-0000-0000-0000-0000000000f9')).status).toBe(404);
    const own = (await db.rows(`select id from public.profiles where account_id = '${w.M.userId}'`))[0]![0];
    const r = await preview(w.O, own);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'invalid_target' });
    expect((await preview(null, x)).status).toBe(401);
    expect((await preview(w.O, 'nope')).status).toBe(400);
    expect((await call('withdraw-consent-preview', w.O, { profile_id: x, extra: true })).status).toBe(400);
  });

  it('STORY-101 AC9 the preview and the withdrawal agree: the dates of a withdrawal made right after the preview are the same to the minute', async () => {
    const x = await adult();
    const p = (await (await preview(w.O, x)).json()) as Record<string, string>;
    const d = (await (await withdraw(w.O, x)).json()) as Record<string, string>;
    for (const key of ['undo_until', 'delete_by', 'backups_gone_by'] as const) expect(Math.abs(Date.parse(p[key]!) - Date.parse(d[key]!)), key).toBeLessThan(120_000);
  });
});

describe('STORY-101 AC10 the list of withdrawn profiles', () => {
  it('STORY-101 AC10 the owner sees every withdrawn profile of the family with can_undo true, with exactly these five fields and no name', async () => {
    const x = await adult('Preview Nani', w.C);
    const y = await adult('Preview Second', c2);
    await adult('Preview NotWithdrawn', w.C);
    await withdraw(w.O, x);
    await withdraw(w.O, y);
    const rows = await listed(w.O);
    expect(rows.map((r) => r.profile_id).sort()).toEqual([x, y].sort());
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual(['backups_gone_by', 'can_undo', 'delete_by', 'profile_id', 'undo_until']);
      expect(r.can_undo).toBe(true);
    }
    expect(JSON.stringify(rows)).not.toMatch(/Preview|Nani|1950/);
    const t = Number((await db.rows(`select (extract(epoch from withdrawn_at) * 1000)::bigint from public.consent_records where subject_profile_id = '${x}'`))[0]![0]);
    const row = rows.find((r) => r.profile_id === x)!;
    expect(Math.abs(Date.parse(String(row.undo_until)) - (t + 7 * DAY))).toBeLessThan(2000);
    expect(Math.abs(Date.parse(String(row.delete_by)) - (t + 23 * DAY))).toBeLessThan(2000);
    expect(Math.abs(Date.parse(String(row.backups_gone_by)) - (t + 30 * DAY))).toBeLessThan(2000);
  });

  it('STORY-101 AC6 AC10 the profile\'s creator sees only the ones they created; the second caregiver, a member, a viewer and another family see none', async () => {
    const x = await adult('Preview Nani', w.C);
    const y = await adult('Preview Second', c2);
    await withdraw(w.O, x);
    await withdraw(w.O, y);
    expect((await listed(w.C)).map((r) => r.profile_id)).toEqual([x]);
    expect((await listed(c2)).map((r) => r.profile_id)).toEqual([y]);
    for (const who of [w.M, w.V, w.O2]) expect(await listed(who), who.name).toEqual([]);
    expect((await list(null)).status).toBe(401);
  });

  it('STORY-101 AC10 a profile that is undone leaves the list; a profile never withdrawn is not on it', async () => {
    const x = await adult();
    expect(await listed(w.O)).toEqual([]);
    await withdraw(w.O, x);
    expect(await listed(w.O)).toHaveLength(1);
    expect((await call('undo-consent-withdrawal', w.O, { profile_id: x, method: 'oral', attested: true, text_version: 'managed-7fd51e33' })).status).toBe(200);
    expect(await listed(w.O)).toEqual([]);
  });

  it('STORY-101 AC10 after 7 days the profile is still listed (the page shows "will be deleted by"), with can_undo false', async () => {
    const x = await adult();
    await withdraw(w.O, x);
    await db.exec(`update public.consent_records set withdrawn_at = now() - interval '8 days', granted_at = now() - interval '20 days' where subject_profile_id = '${x}'`);
    const rows = await listed(w.O);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.can_undo).toBe(false);
    expect(Date.parse(String(rows[0]!.delete_by))).toBeGreaterThan(Date.now());
    expect(await listed(w.C)).toHaveLength(1);
    expect((await listed(w.C))[0]!.can_undo).toBe(false);
  });

  it('STORY-101 AC10 the list changes nothing and refuses a body with extra fields', async () => {
    const x = await adult();
    await withdraw(w.O, x);
    const before = await counts();
    await listed(w.O); await listed(w.C);
    expect(await counts()).toBe(before);
    expect((await call('list-withdrawn-profiles', w.O, { profile_id: x })).status).toBe(400);
  });
});
