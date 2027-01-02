// STORY-108 (S5-A12) on the web, through the real UI, engines and database: add a synthetic digital report, save, read the saved screen, and see its values in the database as Trends reads them
// (`chart_values`). Every expected value is read from the fixture's expected.json and every word from the English catalogue. Needs the local stack. Synthetic fixtures only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { FX, fxFolder, reviewOf, save, seedWorld, word } from './support/suggestions.ts';

interface Fixture { document: { date: string }; expected_removed_pages: number[]; pages: { page: number; kind: string }[]; values: { marker_code: string; value_text: string; page: number }[] }
const fixture = (short: string): Fixture => JSON.parse(readFileSync(join(import.meta.dirname, '../../fixtures/reports', fxFolder(short), 'expected.json'), 'utf8')) as Fixture;
const stored = () => db().rows('select marker_code, value_original, page_no, verification_status from public.lab_values order by marker_code, value_original');
/** The Trends read path, `rpc/chart_values` by POST with the signed-in person's own token (the function answers nothing without one). Call it before signing in. */
function chartReader(page: Page) {
  let session: { authorization: string; apikey: string; origin: string } | undefined;
  page.on('request', (r) => {
    const h = r.headers();
    if (r.url().includes('/rest/v1/') && h.authorization && h.apikey) session = { authorization: h.authorization, apikey: h.apikey, origin: new URL(r.url()).origin };
  });
  return async (profile: string): Promise<string[][]> => {
    const res = await fetch(`${session!.origin}/rest/v1/rpc/chart_values`, { method: 'POST', headers: { authorization: session!.authorization, apikey: session!.apikey, 'content-type': 'application/json' }, body: JSON.stringify({ p_profile: profile }) });
    expect(res.status).toBe(200);
    return ((await res.json()) as { marker_code: string; value_original: string }[]).map((v) => [v.marker_code, v.value_original]);
  };
}
// the device's auto-accept switch as shipped: off, every value waits whatever the server says
const DEVICE_AUTO = (JSON.parse(readFileSync(join(import.meta.dirname, '../../packages/core/src/extraction/thresholds.json'), 'utf8')) as { autoAcceptOn?: boolean }).autoAcceptOn !== false;
const serverSwitch = (on: boolean) => db().exec(`update app.settings set auto_accept_enabled = ${on}`);
const pairs = (rows: string[][]) => rows.map((r) => `${r[0]} ${r[1]}`).sort();

// put the server switch back as it was, for the specs that follow
let serverWas = '';
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); serverWas = (await db().rows('select auto_accept_enabled from app.settings'))[0]![0]!; });
test.afterEach(async () => { await db().exec(`update app.settings set auto_accept_enabled = '${serverWas}'::boolean`); });

test('STORY-108 AC1 AC4 AC14 a digital report: its values are stored on their pages, the screen counts them, and Trends reads the accepted ones', async ({ page }) => {
  const w = await seedWorld(); await serverSwitch(true);
  const charted = chartReader(page);
  const e = fixture('fx01');
  await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
  await save(page);
  await expect(page.getByTestId('upload-saved')).toHaveText(word('upload.savedTo', { name: 'Test Patient A' }));
  for (const id of ['upload-values-read', 'upload-values-waiting']) await expect(page.getByTestId(id)).toHaveCount(0);
  if (!DEVICE_AUTO) await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${e.values.length} values`);

  const rows = await stored();
  expect(pairs(rows)).toEqual(e.values.map((v) => `${v.marker_code} ${v.value_text}`).sort());
  const accepted = rows.filter((r) => r[3] === 'auto_accepted');
  if (DEVICE_AUTO) expect(accepted.length).toBeGreaterThan(0); else expect(accepted).toEqual([]);
  expect(pairs(await charted(w.patientA))).toEqual(pairs(accepted));
  if (!DEVICE_AUTO) await expect(page.getByTestId('upload-values-trends')).toHaveCount(0);
  else if (accepted.length === rows.length) await expect(page.getByTestId('upload-values-trends')).toHaveText(word('upload.values.allInTrends_other', { count: accepted.length }));
  else {
    await expect(page.getByTestId('upload-values-trends')).toHaveText(word(`upload.values.someInTrends_${accepted.length === 1 ? 'one' : 'other'}`, { count: accepted.length }));
    const wait = rows.length - accepted.length; await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${wait} ${wait === 1 ? 'value' : 'values'}`);
  }
});

test('STORY-108 AC4 with the server switch off every value waits, the screen says so, and Trends reads none', async ({ page }) => {
  const w = await seedWorld(); await serverSwitch(false);
  const charted = chartReader(page);
  const e = fixture('fx01');
  await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
  await save(page);
  await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${e.values.length} values`);
  await expect(page.getByTestId('upload-values-read')).toHaveCount(0);
  await expect(page.getByTestId('upload-values-trends')).toHaveCount(0);
  expect((await stored()).every((r) => r[3] === 'pending')).toBe(true);
  expect(await charted(w.patientA)).toEqual([]);
});

test('STORY-108 AC2 pages removed before storing: each value is on its page of the stored file', async ({ page }) => {
  const w = await seedWorld();
  const e = fixture('fx18');
  await reviewOf(page, FX(fxFolder('fx18')), w.patientA);
  await save(page);
  const removed = Number((await db().rows('select removed_page_count from public.documents'))[0]![0]);
  const blank = e.expected_removed_pages.filter((n) => e.pages.find((x) => x.page === n)!.kind === 'blank');
  expect(blank.length).toBe(1);
  expect(removed).toBe(blank.length);
  const newPage = (old: number) => old - blank.filter((p) => p < old).length;
  const got = (await stored()).map((r) => `${r[0]} ${r[1]} ${r[2]}`).sort();
  expect(got).toEqual(e.values.map((v) => `${v.marker_code} ${v.value_text} ${newPage(v.page)}`).sort());
});
