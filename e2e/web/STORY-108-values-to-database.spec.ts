// STORY-108 (S5-A12) on the web, through the real UI, engines and database: add a synthetic digital report, save, read the saved screen, and see its values in the database as Trends reads them
// (`chart_values`). Every expected value is read from the fixture's expected.json and every word from the English catalogue. Needs the local stack. Synthetic fixtures only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { FX, fxFolder, reviewOf, save, seedWorld, word } from './support/suggestions.ts';

interface Fixture { document: { date: string }; expected_removed_pages: number[]; values: { marker_code: string; value_text: string; page: number }[] }
const fixture = (short: string): Fixture => JSON.parse(readFileSync(join(import.meta.dirname, '../../fixtures/reports', fxFolder(short), 'expected.json'), 'utf8')) as Fixture;
const stored = () => db().rows('select marker_code, value_original, page_no, verification_status from public.lab_values order by marker_code, value_original');
const charted = (profile: string) => db().rows(`select marker_code, value_original from public.chart_values('${profile}') order by marker_code, value_original`);
const serverSwitch = (on: boolean) => db().exec(`update app.settings set auto_accept_enabled = ${on}`);
const pairs = (rows: string[][]) => rows.map((r) => `${r[0]} ${r[1]}`).sort();

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });
test.afterEach(async () => { await serverSwitch(false); });

test('STORY-108 AC1 AC4 AC14 a digital report: its values are stored on their pages, the screen counts them, and Trends reads the accepted ones', async ({ page }) => {
  const w = await seedWorld(); await serverSwitch(true);
  const e = fixture('fx01');
  await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
  await save(page);
  await expect(page.getByTestId('upload-saved-to')).toHaveText(word('upload.savedTo', { name: 'Test Patient A' }));
  await expect(page.getByTestId('upload-values-read')).toHaveText(word('upload.values.read_other', { count: e.values.length }));

  const rows = await stored();
  expect(pairs(rows)).toEqual(e.values.map((v) => `${v.marker_code} ${v.value_text}`).sort());
  const accepted = rows.filter((r) => r[3] === 'auto_accepted');
  expect(accepted.length).toBeGreaterThan(0);
  expect(pairs(await charted(w.patientA))).toEqual(pairs(accepted));
  if (accepted.length === rows.length) await expect(page.getByTestId('upload-values-trends')).toHaveText(word('upload.values.allInTrends_other'));
  else {
    await expect(page.getByTestId('upload-values-trends')).toContainText('in Trends');
    await expect(page.getByTestId('upload-values-waiting')).toContainText('waiting to be checked');
  }
});

test('STORY-108 AC4 with the server switch off every value waits, the screen says so, and Trends reads none', async ({ page }) => {
  const w = await seedWorld(); await serverSwitch(false);
  const e = fixture('fx01');
  await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
  await save(page);
  await expect(page.getByTestId('upload-values-waiting')).toContainText(word('upload.values.waiting_other', { count: e.values.length }));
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
  expect(removed).toBeGreaterThan(0);
  const newPage = (old: number) => old - e.expected_removed_pages.filter((p) => p < old).length;
  const got = (await stored()).map((r) => `${r[0]} ${r[1]} ${r[2]}`).sort();
  expect(got).toEqual(e.values.map((v) => `${v.marker_code} ${v.value_text} ${newPage(v.page)}`).sort());
});
