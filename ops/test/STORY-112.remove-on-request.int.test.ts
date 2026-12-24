// STORY-112 AC7: docs/ops/REMOVAL.md, followed for made-up families on the local stack. The SQL is READ FROM THE PAGE and run as the SQL Editor runs it (postgres, the
// block drops to service_role itself), the purge is `node ops/purge.ts`, and the files go through the real upload flow to the S3 stand-in. Synthetic data only.
// Env as the other integration tests: SUPABASE_URL, SUPABASE_DB_URL, JOB_SECRET and the storage values of backend/supabase/functions/tests/helpers/storage.ts.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runExport } from '../../packages/core/src/export/index.ts';
import { createExportSource } from '../../packages/core/src/export/sources.ts';
import { openDb, requireEnv } from '../../backend/supabase/functions/tests/helpers/flow.ts';
import { resetSql } from '../../e2e/support/seed.ts';
import { buildWorld, type Actor, type World } from '../../backend/supabase/functions/tests/helpers/slice3.ts';
import { completeUpload, createUpload, pdfBytes, putFile, readJson, signDownload, storageEnv, uploadReq } from '../../backend/supabase/functions/tests/helpers/storage.ts';

const page = readFileSync(resolve(import.meta.dirname, '../../docs/ops/REMOVAL.md'), 'utf8').replaceAll('\r\n', '\n');
/** The n-th ```sql block under the heading that starts with `heading`, with the placeholders filled in as the page says. */
function block(heading: string, fill: Record<string, string>, n = 0): string {
  const from = page.indexOf(`\n${heading}`);
  if (from < 0) throw new Error(`no heading ${heading}`);
  const found = [...page.slice(from).matchAll(/^[ \t]*```sql\n([\s\S]*?)^[ \t]*```/gm)][n];
  if (!found) throw new Error(`no SQL block ${n} under ${heading}`);
  let sql = found[1]!;
  for (const [name, value] of Object.entries(fill)) sql = sql.replaceAll(`<${name}>`, value);
  const left = /<[A-Z][^>\n]*>/.exec(sql);
  if (left) throw new Error(`placeholder left in: ${left[0]}`);
  return sql;
}

let db: Awaited<ReturnType<typeof openDb>>;
let editor: pg.Client; // the SQL Editor
let w: World;

/** Runs a block of the page. Returns the rows of every statement, or the error message (after rolling back, as closing the tab does). */
async function run(sql: string): Promise<{ rows: Record<string, unknown>[]; error: string }> {
  try {
    const r = await editor.query(sql);
    return { rows: (Array.isArray(r) ? r : [r]).flatMap((x) => x.rows as Record<string, unknown>[]), error: '' };
  } catch (e) {
    await editor.query('rollback');
    return { rows: [], error: (e as Error).message };
  }
}
const one = async (sql: string): Promise<string> => (await db.rows(sql))[0]?.[0] ?? '';
const count = async (sql: string) => Number(await one(sql));

function purge(): void {
  const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../purge.ts')], { encoding: 'utf8', env: { ...process.env }, timeout: 180_000 });
  expect(r.stdout).toBe('ok\n');
}

const profileOf = (a: Actor) => one(`select own_profile_id from public.memberships where account_id = '${a.userId}'`);

interface Report { id: string; profile: string; provider: string; key: string; values: string[] }
/** A report uploaded by its person, with `n` confirmed values, each corrected once with a reason (so it has a history entry). */
async function report(who: Actor, n: number, big = false): Promise<Report> {
  await db.exec('delete from public.rate_limit_hits');
  const profile = await profileOf(who);
  const bytes = pdfBytes(big ? storageEnv().threshold + 1 : 200);
  const created = await readJson(await createUpload(who, uploadReq(profile, bytes)));
  expect((await putFile(created, bytes)).status).toBeLessThan(300);
  expect((await completeUpload(who, created.document_id)).status).toBe(200);
  const id = String(created.document_id);
  const [provider, key] = (await db.rows(`select storage_provider, object_key from public.documents where id = '${id}'`))[0]!;
  await db.exec(`insert into public.document_pages (document_id, page_no, text) values ('${id}', 1, 'made-up page text')`);
  const values: string[] = [];
  for (let i = 0; i < n; i++) {
    const value = randomUUID();
    values.push(value);
    await db.exec(`insert into public.lab_values (id, document_id, profile_id, page_no, bbox, raw_text, marker_code, value_original, unit_original, value_normalised, unit_normalised, verification_status, taken_on)
      values ('${value}', '${id}', '${profile}', 1, '{0.1,${(i + 1) / 10},0.5,0.05}', 'CanaryRow 1820', 'CHOL', '1820', 'mg/dL', 1820, 'mg/dL', 'confirmed', '2026-01-15')`);
    await db.exec(`begin; select set_config('request.jwt.claims', '{"sub":"${who.userId}","role":"authenticated"}', true); set local role authenticated;
      select public.correct_reading('${value}', (select version from public.lab_values where id = '${value}'), '182', 'mg/dL', 182, 'mg/dL', 'CHOL', 'other', 'CanaryReason ${value}'); commit;`);
  }
  return { id, profile, provider: provider!, key: key!, values };
}

/** The stored file, asked for through a real signed link. Once the report's row is gone, a throw-away row pointing at the same object is made to ask (object keys are unique). */
async function fileStatus(who: Actor, r: Report): Promise<number> {
  await db.exec('delete from public.rate_limit_hits');
  const there = (await count(`select count(*) from public.documents where id = '${r.id}'`)) === 1;
  const ask = there ? r.id : randomUUID();
  if (!there) await db.exec(`insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, storage_provider, object_key, status)
    values ('${ask}', '${r.profile}', '${who.userId}', repeat('a', 64), repeat('b', 64), 'application/pdf', 200, '${r.provider}', '${r.key}', 'ready')`);
  try {
    const signed = await readJson(await signDownload(who, ask));
    return (await fetch(String(signed.url), { headers: { range: 'bytes=0-4' } })).status;
  } finally {
    if (!there) await db.exec(`delete from public.documents where id = '${ask}'`);
  }
}

/** "Download my data" as the app builds it, with the person's own reads: every JSON and text file of the archive. */
async function download(who: Actor): Promise<Map<string, string>> {
  await db.exec('delete from public.rate_limit_hits');
  const source = createExportSource({ url: process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321', publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '', fetchFn: fetch }, async () => who.accessToken);
  const files = new Map<string, string>();
  await runExport('mine', {
    source: source.source, openFile: source.openFile, onProgress: () => {}, recordExport: async () => {}, log: () => {}, now: () => new Date(),
    writer: {
      add: async (path, data) => {
        if (data instanceof Uint8Array) files.set(path, new TextDecoder().decode(data));
        else for await (const chunk of data) void chunk; // a report file: read to the end, not kept
      },
      close: async () => {},
      abort: async () => {},
    },
  });
  return files;
}

/** Every row of every table in `public`, as text. */
async function snapshot(): Promise<string[]> {
  const tables = (await db.rows(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)).map((r) => r[0]!);
  const all: string[] = [];
  for (const t of tables) for (const r of await db.rows(`select to_jsonb(x)::text from public."${t}" x`)) all.push(`${t} ${r[0]}`);
  return all;
}
/** Nothing changed but rows that name one of `ids`; the only new rows are in the activity log and the job's own bookkeeping. */
function expectOnlyTouched(before: string[], after: string[], ids: string[]): void {
  const now = new Set(after);
  const then = new Set(before);
  const about = (row: string) => ids.some((i) => row.includes(i));
  expect(before.filter((row) => !now.has(row) && !about(row) && !row.startsWith('rate_limit_hits ')), 'rows about something else that changed or went').toEqual([]);
  expect(after.filter((row) => !then.has(row) && !about(row) && !/^(activity_log|rate_limit_hits) /.test(row)), 'new rows about something else').toEqual([]);
}
/** Entries that still hold content, of these values or this report. */
const held = (values: string[], reportId?: string) =>
  count(`select count(*) from public.change_history where (lab_value_id in (${values.map((v) => `'${v}'`).join(',')})${reportId ? ` or document_id = '${reportId}'` : ''})
    and (before is not null or after is not null or reason is not null or reason_code is not null)`);
const list = (ids: string[]) => ids.map((i) => `'${i}'`).join(', ');

beforeAll(async () => {
  requireEnv();
  if (!process.env.JOB_SECRET) throw new Error('JOB_SECRET must be set');
  storageEnv();
  db = await openDb();
  await db.exec(resetSql());
  w = await buildWorld(db);
  editor = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' });
  await editor.connect();
}, 180_000);
afterAll(async () => { await editor?.end(); await db?.close(); });

describe('STORY-112 AC7 following the removal page', { timeout: 120_000 }, () => {
  it('STORY-112 AC7 an id that does not exist, or belongs to another person, changes nothing and says so; no message holds a value or a reason', async () => {
    const r = await report(w.M, 2);
    const other = await profileOf(w.C);
    const before = await snapshot();
    const wrong = [
      { REPORT: r.id, PROFILE: other },
      { REPORT: randomUUID(), PROFILE: r.profile },
    ];
    const said: string[] = [];
    for (const x of wrong) {
      said.push((await run(block('### A.', { 'REPORT ID': x.REPORT, 'PROFILE ID': x.PROFILE, CODE: 'data_request' }))).error);
      said.push((await run(block('### B.', { 'REPORT ID': x.REPORT, 'PROFILE ID': x.PROFILE, CODE: 'data_request', 'NUMBER OF VALUES IN STEP 2': '2' }))).error);
    }
    said.push((await run(block('### B.', { 'REPORT ID': r.id, 'PROFILE ID': r.profile, CODE: 'data_request', 'NUMBER OF VALUES IN STEP 2': '1' }))).error);
    said.push((await run(block('### C.', { 'VALUE ID': r.values[0]!, 'PROFILE ID': other, CODE: 'data_request' }))).error);
    said.push((await run(block('### C.', { 'VALUE ID': randomUUID(), 'PROFILE ID': r.profile, CODE: 'data_request' }))).error);
    for (const message of said) expect(message).toMatch(/^(nothing changed: |not_found$)/);
    expect(said.join(' ')).not.toMatch(/Canary|1820|182/);
    expect(await snapshot()).toEqual(before);
  });

  it('STORY-112 AC7 one result: out of charts, lists and the download, its history content and reason erased; the report, its file and the other results stay', async () => {
    const r = await report(w.M, 3);
    const [gone, ...kept] = r.values as [string, string, string];
    const before = await snapshot();
    const found = await run(block('## 2.', { 'REPORT ID': r.id }, 2));
    expect(found.rows.map((x) => x.id)).toEqual(r.values);
    expect(Object.keys(found.rows[0]!).join()).not.toMatch(/value|unit|raw|marker|lab|doctor/);
    const c = await run(block('### C.', { 'VALUE ID': gone, 'PROFILE ID': r.profile, CODE: 'data_request' }));
    expect(c.error).toBe('');
    expect(c.rows).toEqual([{ emptied: 1 }]);
    expectOnlyTouched(before, await snapshot(), [gone]);
    expect(await one(`select verification_status || ':' || concat(value_original, unit_original, value_normalised, unit_normalised, marker_code, flag, raw_text, source_summary, taken_on, ref_range_text, ref_low, ref_high, bbox) from public.lab_values where id = '${gone}'`)).toBe('rejected:');
    expect(await held([gone])).toBe(0);
    expect(await held(kept)).toBe(2);
    expect(await count(`select count(*) from public.change_history x where to_jsonb(x)::text like '%CanaryReason ${gone}%'`)).toBe(0);
    expect(await count(`select count(*) from public.lab_values where id in (${list(kept)}) and verification_status = 'confirmed' and value_original = '182'`)).toBe(2);
    expect(await fileStatus(w.M, r)).toBeLessThan(300);
    expect(await count(`select count(*) from public.document_pages where document_id = '${r.id}'`)).toBe(1);
    expect((await run(block('### C.', { 'VALUE ID': gone, 'PROFILE ID': r.profile, CODE: 'data_request' }))).error, 'run again').toBe('');
  });

  it('STORY-112 AC7 the removed result is in no download; a rejected "Not a test result" row still is', async () => {
    const r = await report(w.M, 2);
    const [gone, kept] = r.values as [string, string];
    // only a value still waiting for review can be set aside as "Not a test result"
    const notAResult = randomUUID();
    await db.exec(`insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, verification_status) values ('${notAResult}', '${r.id}', '${r.profile}', 1, 'CanaryFooter', 'pending')`);
    await db.exec(`begin; select set_config('request.jwt.claims', '{"sub":"${w.M.userId}","role":"authenticated"}', true); set local role authenticated;
      update public.lab_values set verification_status = 'rejected' where id = '${notAResult}'; commit;`);
    expect((await run(block('### C.', { 'VALUE ID': gone, 'PROFILE ID': r.profile, CODE: 'data_request' }))).error).toBe('');
    const files = await download(w.M);
    const ids = (JSON.parse(files.get('lab_values.json')!) as { id: string }[]).map((v) => v.id);
    expect(ids).not.toContain(gone);
    expect(ids).toEqual(expect.arrayContaining([notAResult, kept]));
    expect(files.get('corrections.json')).toContain('The details were removed by the app administrator.');
    for (const [name, text] of files) expect(text, name).not.toContain(`CanaryReason ${gone}`);
  });

  it('STORY-112 AC7 a report, values kept: row, pages and file gone the same day; the values stay, marked source deleted', async () => {
    const r = await report(w.M, 2);
    const bystander = await report(w.C, 1);
    expect(await fileStatus(w.M, r)).toBeLessThan(300);
    const before = await snapshot();
    expect((await run(block('### A.', { 'REPORT ID': r.id, 'PROFILE ID': r.profile, CODE: 'data_request' }))).error).toBe('');
    purge();
    const checked = await run(block('## 5.', { 'REPORT ID': r.id, 'VALUE ID': r.values[0]! }));
    expect(checked.rows[0]).toEqual({ report: '0', pages: '0' });
    expect(await count(`select count(*) from public.lab_values where id in (${list(r.values)}) and source_deleted and document_id is null and verification_status = 'confirmed'`)).toBe(2);
    expect(await fileStatus(w.M, r)).toBe(404);
    expect(await count(`select count(*) from public.document_pages where document_id = '${bystander.id}'`)).toBe(1);
    expect(await fileStatus(w.C, bystander)).toBeLessThan(300);
    expectOnlyTouched(before, await snapshot(), [r.id, ...r.values]);
    purge(); // a step that failed can be run again
  });

  it('STORY-112 AC7 a report and its values (on B2): everything gone, history content and reasons erased, nothing else changed', async () => {
    const r = await report(w.M, 2, true);
    expect(r.provider).toBe('b2');
    const stays = await report(w.M, 1);
    const before = await snapshot();
    expect((await run(block('### B.', { 'REPORT ID': r.id, 'PROFILE ID': r.profile, CODE: 'wrong_person', 'NUMBER OF VALUES IN STEP 2': '2' }))).error).toBe('');
    purge();
    expect(await count(`select count(*) from public.documents where id = '${r.id}'`)).toBe(0);
    expect(await count(`select count(*) from public.document_pages where document_id = '${r.id}'`)).toBe(0);
    expect(await count(`select count(*) from public.lab_values where id in (${list(r.values)})`)).toBe(0);
    expect(await held(r.values, r.id)).toBe(0);
    for (const v of r.values) expect(await count(`select count(*) from public.change_history x where to_jsonb(x)::text like '%CanaryReason ${v}%'`)).toBe(0);
    expect(await held(stays.values)).toBe(1);
    expect(await fileStatus(w.M, r)).toBe(404);
    expectOnlyTouched(before, await snapshot(), [r.id, ...r.values]);
  });

  it('STORY-112 AC7 a report already in the Trash is removed now too, not at the end of its 30 days (A and B)', async () => {
    for (const which of ['A', 'B'] as const) {
      const r = await report(w.M, 1);
      await db.exec(`update public.documents set deleted_at = now() - interval '2 days', deleted_by = '${w.M.userId}' where id = '${r.id}'`);
      const fill = { 'REPORT ID': r.id, 'PROFILE ID': r.profile, CODE: 'data_request', 'NUMBER OF VALUES IN STEP 2': '1' };
      expect((await run(block(`### ${which}.`, fill))).error, which).toBe('');
      // security RQ1: re-dating a trashed report is no restore
      expect(await count(`select count(*) from public.activity_log where document_id = '${r.id}' and action = 'restore'`), which).toBe(0);
      if (which === 'A') expect(await count(`select count(*) from public.lab_values where id in (${list(r.values)}) and source_deleted`), which).toBe(1);
      purge();
      expect(await count(`select count(*) from public.documents where id = '${r.id}'`), which).toBe(0);
      expect(await fileStatus(w.M, r), which).toBe(404);
    }
  });
});
