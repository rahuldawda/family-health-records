// STORY-101 AC10 (decided 23 Dec 2026): through the real Edge Function, an undo records the version the app sends, and only the current published one.
// An app that sends none (installed before this change) gets consent_missing, not bad_request, and nothing is written.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, requireEnv } from './helpers/flow.ts';
import { resetSql } from '../../../../e2e/support/seed.ts';
import { buildWorld, call, type World } from './helpers/slice3.ts';

const OLD = 'managed-985a8bdb';
const NEW = 'managed-10100002';

let db: Awaited<ReturnType<typeof openDb>>;
let w: World;
const unpublish = () => db.exec(`delete from public.consent_records where text_version = '${NEW}'; delete from public.consent_text_versions where text_version = '${NEW}'`);
beforeAll(async () => { requireEnv(); db = await openDb(); await db.exec(resetSql()); w = await buildWorld(db); await unpublish(); }, 180_000);
// later test files add people with the seed's own version: leave no newer published text behind
afterAll(async () => { if (db) await unpublish(); await db?.close(); });

describe('STORY-101 AC10 the version the screen showed', () => {
  it('STORY-101 AC10 no version and an older version are refused and write nothing; the current one is recorded', async () => {
    const x = (await db.rows(`insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship) values ('${w.g1}', 'Version Nani', '1950-03-12', '${w.C.userId}', 'parent') returning id`))[0]![0]!;
    await db.exec(`insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${x}', 'managed_adult', 'caregiver_on_behalf', '${OLD}', 'oral')`);
    expect((await call('withdraw-consent', w.O, { profile_id: x })).status).toBe(200);
    await db.exec(`insert into public.consent_text_versions (kind, text_version) values ('managed_adult', '${NEW}')`);
    const base = { profile_id: x, method: 'oral', attested: true };
    for (const body of [base, { ...base, text_version: 7 }]) {
      const res = await call('undo-consent-withdrawal', w.O, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'consent_missing' });
    }
    const replaced = await call('undo-consent-withdrawal', w.O, { ...base, text_version: OLD });
    expect(replaced.status).toBe(409);
    expect(await replaced.json()).toEqual({ error: 'consent_outdated' });
    const records = () => db.rows(`select text_version, (withdrawn_at is null)::int from public.consent_records where subject_profile_id = '${x}' order by 2, 1`);
    expect(await records()).toEqual([[OLD, '0']]);
    expect((await call('undo-consent-withdrawal', w.O, { ...base, text_version: NEW })).status).toBe(200);
    expect(await records()).toEqual([[OLD, '0'], [NEW, '1']]);
  });
});
