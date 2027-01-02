// STORY-108 (S5-A12) acceptance, qa-lead: a digital PDF added on the web ends with its values stored and visible (report screen, Trends, Values to check), a failed or partial read is said and loses nothing, a retry
// does not double values, and a person without permission cannot write them. Real stack; synthetic reports only. Sentences and ids: docs/design/contracts/S5-A12.md. Plan: docs/testing/s5/S5-A12.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs, type Family, type Role } from './support/family.ts';
import { startUpload, tempFile, watchUpload } from './support/upload.ts';
import { CBC, valuesPdf } from './support/values-pdf.ts';

const FIXTURE = resolve(import.meta.dirname, '../../fixtures/reports/fx13-flags-and-inequalities-digital');
interface Exp { marker_code: string; value_text: string; unit: string; ref_range_text: string; flag: 'H' | 'L' | null; page: number }
const expected = JSON.parse(readFileSync(`${FIXTURE}/expected.json`, 'utf8')) as { document: { date: string }; values: Exp[] };
const report = () => tempFile('synthetic.pdf', readFileSync(`${FIXTURE}/report.pdf`));

let fam: Family;
// the device ships with auto-accept on; the server switch is the real one (OD-036): on for these tests, and put back as it was for the specs that follow
let serverWas = '';
test.beforeEach(async () => {
  requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), ['member', 'viewer']);
  serverWas = (await db().rows('select auto_accept_enabled from app.settings'))[0]![0]!;
  await db().exec('update app.settings set auto_accept_enabled = true');
});
test.afterEach(async () => { await db().exec(`update app.settings set auto_accept_enabled = '${serverWas}'::boolean`); });

const COLS = 'id, document_id, profile_id, marker_code, value_original, unit_original, ref_range_text, flag, page_no, taken_on, verification_status, confidence, origin';
async function stored() {
  return (await db().rows(`select ${COLS} from public.lab_values order by page_no, marker_code`)).map((r) => ({
    id: r[0]!, documentId: r[1]!, profileId: r[2]!, marker: r[3]!, value: r[4]!, unit: r[5]!, range: r[6]!, flag: r[7]!, page: Number(r[8]), date: r[9]!, status: r[10]!, confidence: Number(r[11]), origin: r[12]! }));
}
const documents = async () => (await db().rows('select id, status from public.documents order by id')).map((r) => ({ id: r[0]!, status: r[1]! }));
const T = (page: Page, id: string) => page.getByTestId(id);
async function pick(page: Page, file: string): Promise<void> {
  expect(await startUpload(page, file, fam.owner.profileId)).toBe('review');
}
async function save(page: Page): Promise<void> {
  await T(page, 'upload-save').click();
  await expect(T(page, 'upload-saved')).toBeVisible({ timeout: 60_000 });
}
/** The values Trends would read (`rpc/chart_values`, with the signed-in person's own token). Call before signing in. */
function chartReader(page: Page) {
  let session: { authorization: string; apikey: string; origin: string } | undefined;
  page.on('request', (r) => {
    const h = r.headers();
    if (r.url().includes('/rest/v1/') && h.authorization && h.apikey) session = { authorization: h.authorization, apikey: h.apikey, origin: new URL(r.url()).origin };
  });
  return async (profile: string): Promise<string[]> => {
    const res = await fetch(`${session!.origin}/rest/v1/rpc/chart_values`, { method: 'POST', headers: { authorization: session!.authorization, apikey: session!.apikey, 'content-type': 'application/json' }, body: JSON.stringify({ p_profile: profile }) });
    expect(res.status).toBe(200);
    return ((await res.json()) as { value_original: string }[]).map((v) => v.value_original);
  };
}
const n = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

test('STORY-108 AC-1 AC-2 AC-14 web: every value of a digital report is stored with its unit, range, flag, page and date, and the counts on "Saved" are the stored ones', async ({ page }) => {
  await signInAs(page, 'owner');
  await pick(page, report()); await save(page);
  const rows = await stored();
  for (const e of expected.values) {
    const hit = rows.find((r) => r.marker === e.marker_code && n(r.value) === n(e.value_text) && r.page === e.page);
    expect(hit, `${e.marker_code} on page ${e.page}`).toBeTruthy();
    expect([n(hit!.unit), n(hit!.range), hit!.flag || null], e.marker_code).toEqual([n(e.unit), n(e.ref_range_text), e.flag]);
    expect(hit).toMatchObject({ profileId: fam.owner.profileId, date: expected.document.date, origin: 'parser' });
  }
  expect((await documents()).map((d) => d.status)).toEqual(['ready']);
  const accepted = rows.filter((r) => r.status === 'auto_accepted').length; const waiting = rows.filter((r) => r.status === 'pending').length;
  expect(accepted + waiting).toBe(rows.length);
  expect(accepted, 'fx13 has values the app is sure of').toBeGreaterThan(0);
  expect(waiting, 'and values with < or > that wait').toBeGreaterThan(0);
  await expect(T(page, 'upload-values-read')).toHaveCount(0);
  await expect(T(page, 'upload-values-trends')).toContainText(`${accepted} value`);
  await expect(T(page, 'upload-check-values')).toHaveText(`Check ${waiting} ${waiting === 1 ? 'value' : 'values'}`);
  await expect(T(page, 'upload-values-own-copy')).toHaveCount(0);
  await expect(T(page, 'upload-values-not-read')).toHaveCount(0);
});

test('STORY-108 AC-4 web: a stored value shows on the report screen and in Trends; a waiting one can be checked beside the paper and then shows too', async ({ page }) => {
  const charted = chartReader(page);
  const chartedValues = async () => (await charted(fam.owner.profileId)).sort();
  await signInAs(page, 'owner');
  await pick(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '12 Mar 2026' }))); await save(page);
  const rows = await stored();
  const sure = rows.find((r) => r.status === 'auto_accepted')!; const wait = rows.find((r) => r.status === 'pending')!;
  expect(sure, 'one the app is sure of').toBeTruthy();
  expect(wait, 'and one that waits').toBeTruthy();
  const accepted = rows.filter((r) => r.status === 'auto_accepted');
  expect(await chartedValues(), 'Trends reads the accepted values and no waiting one').toEqual(accepted.map((r) => r.value).sort());
  const inTrends = async (row: typeof wait) => {
    await page.goto('/trends');
    await T(page, `trends-row-${row.marker}`).click();
    await expect.poll(async () => ((await T(page, `trend-result-${row.id}`).textContent()) ?? '').replaceAll(',', '')).toContain(row.value); // one test is the list of its results, a long number grouped for reading (STORY-133)
  };
  await page.goto(`/reports/${sure.documentId}`);
  const waits = rows.length - accepted.length; await expect(T(page, 'report-check')).toHaveText(`${waits} ${waits === 1 ? 'value' : 'values'} to check`); // the rows say which are in Trends (point 32)
  await expect(T(page, `report-value-value-${sure.id}`)).toContainText(sure.value);
  await expect(T(page, `report-value-${sure.id}`)).toContainText('Unverified');
  await expect(T(page, `report-value-tocheck-${wait.id}`)).toBeVisible();
  await page.goto('/trends');
  await expect(T(page, `trends-row-${sure.marker}`)).toContainText('Unverified');
  await expect(T(page, `trends-row-${wait.marker}`)).toHaveCount(0);
  await inTrends(sure);
  await expect(T(page, `trend-result-${sure.id}`)).toContainText('Unverified');
  await page.goto(`/values-to-check/${wait.id}`);
  await expect(T(page, 'review-read')).toContainText(wait.value);
  await expect(T(page, 'review-read')).toContainText(wait.unit);
  await T(page, 'review-yes').click();
  await T(page, 'review-done-close').or(T(page, 'review-check-back')).click();
  await expect.poll(async () => (await stored()).find((r) => r.id === wait.id)!.status).toBe('confirmed');
  await inTrends(wait);
  await expect(T(page, `trend-result-${wait.id}`)).not.toContainText('Unverified');
  expect(await chartedValues()).toEqual([...accepted, wait].map((r) => r.value).sort());
});

test('STORY-108 AC-5 M1 web: a scan with an OCR layer, drawn in strips, is stored to be checked: nothing is auto_accepted and its pages are not text_layer', async ({ page }) => {
  const charted = chartReader(page);
  await signInAs(page, 'owner');
  await pick(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC, strips: 8 }], { date: '12 Mar 2026' }))); await save(page);
  const rows = await stored();
  expect(rows).toHaveLength(CBC.length);
  expect(rows.filter((r) => r.status !== 'pending')).toEqual([]);
  expect((await db().rows('select text_source from public.document_pages')).map((r) => r[0])).not.toContain('text_layer');
  expect(await charted(fam.owner.profileId)).toEqual([]);
  await expect(T(page, 'upload-check-values')).toHaveText(`Check ${CBC.length} values`);
  await expect(T(page, 'upload-values-trends')).toHaveCount(0);
  // the control: the same rows as born-digital text, with the same server, do get accepted, so it is the picture that holds them
  await page.goto('/');
  await pick(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '13 Mar 2026' }))); await save(page);
  expect((await stored()).filter((r) => r.status === 'auto_accepted').length).toBeGreaterThan(0);
  expect((await charted(fam.owner.profileId)).length).toBeGreaterThan(0);
});

test('STORY-108 AC-10 AC-11 web: a values write that fails says nothing was added and keeps the check screen; Save again stores one report and each value once', async ({ page }) => {
  await signInAs(page, 'owner');
  let fail = true;
  await page.route('**/rest/v1/lab_values*', async (route) => { if (route.request().method() === 'POST' && fail) { fail = false; await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); } else await route.continue(); });
  await pick(page, report());
  await T(page, 'upload-save').click();
  await expect(T(page, 'upload-save-failed')).toContainText('Not saved. Try again.');
  expect(await stored()).toEqual([]);
  expect((await documents()).filter((d) => d.status === 'ready')).toEqual([]);
  await save(page);
  const rows = await stored();
  expect((await documents()).filter((d) => d.status === 'ready')).toHaveLength(1);
  expect(new Set(rows.map((r) => `${r.page}|${r.marker}|${r.value}`)).size).toBe(rows.length);
  expect(rows.length).toBeGreaterThanOrEqual(expected.values.length);
});

test('STORY-108 AC-11 web: the answer of complete is lost: Save again adds no second report and no second value', async ({ page }) => {
  await signInAs(page, 'owner');
  const sent = await watchUpload(page);
  let lose = 2;
  await page.route('**/functions/v1/complete-upload', async (route) => { if (route.request().method() === 'POST' && lose > 0) { lose -= 1; await route.fetch(); await route.abort(); } else await route.continue(); });
  await pick(page, report());
  await T(page, 'upload-save').click();
  await expect(T(page, 'upload-save-unsure')).toContainText('This may not be saved. Check your internet, then press Save report again.');
  await expect(T(page, 'upload-save-failed')).toHaveCount(0);
  const before = (await stored()).length;
  await save(page);
  expect((await stored()).length).toBe(before);
  expect(await documents()).toHaveLength(1);
  expect(sent.kinds().filter((k) => k === 'values')).toHaveLength(1);
});

test('STORY-108 AC-12 web: values the server will not take: the report is saved and the person is told its values are not', async ({ page }) => {
  await signInAs(page, 'owner');
  await page.route('**/rest/v1/lab_values*', async (route) => { if (route.request().method() === 'POST') await route.fulfill({ status: 403, contentType: 'application/json', body: '{"code":"42501"}' }); else await route.continue(); });
  await pick(page, report()); await save(page);
  await expect(T(page, 'upload-values-not-saved')).toHaveText('The report is saved, but its values are not. They will not show in Trends. Check them on your own copy.');
  await expect(T(page, 'upload-values-read')).toHaveCount(0);
  expect((await documents()).map((d) => d.status)).toEqual(['ready']);
});

// four scanned pages of five: more than the share a removal may take, so page removal (on in the test build only) leaves every page in place
test('STORY-108 AC-6 web: a partial read says how many pages were not read, and keeps the values of the others', async ({ page }) => {
  await signInAs(page, 'owner');
  await pick(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }, { strips: 1 }, { strips: 1 }, { strips: 1 }, { strips: 1 }], { date: '12 Mar 2026' }))); await save(page);
  expect(await stored()).toHaveLength(CBC.length);
  await expect(T(page, 'upload-values-pages-unread')).toHaveText('4 pages could not be read.');
  await expect(T(page, 'upload-values-own-copy')).toHaveText('Look at your own copy for the rest.');
});

test('STORY-108 AC-14 web: a report with no date says its values cannot show in Trends, and never says they are there', async ({ page }) => {
  await signInAs(page, 'owner');
  await pick(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }])));
  await expect(T(page, 'upload-values-date-help')).toHaveText('Without a date, the values cannot show in Trends.');
  await save(page);
  await expect(T(page, 'upload-values-no-date')).toHaveText('This report has no date, so its values cannot show in Trends.');
  await expect(T(page, 'upload-values-trends')).toHaveCount(0);
  expect((await stored()).map((r) => r.date)).toEqual(CBC.map(() => ''));
});

test('STORY-108 AC-15 web: no value is put in the console or in any address', async ({ page }) => {
  const seen: string[] = [];
  page.on('console', (m) => seen.push(m.text()));
  page.on('request', (r) => seen.push(r.url()));
  await signInAs(page, 'owner');
  await pick(page, report()); await save(page);
  expect((await stored()).length).toBeGreaterThan(0);
  for (const word of ['Hemoglobin', 'HGB', expected.values[0]!.value_text.concat(' ', expected.values[0]!.unit)]) expect(seen.filter((s) => s.includes(word)), word).toEqual([]);
});

// passes before the feature: the policy of S4-3 already refuses. It guards that the new write path does not come with a wider policy. The owner's write is the positive control.
test('STORY-108 permissions (STORY-059): a viewer, and a member for another person, cannot write values to an open upload; the owner can', async ({ page, browser, baseURL }) => {
  const sessionOf = async (p: Page, role: Role) => {
    const req = p.waitForRequest((r) => r.url().includes('/rest/v1/') && !!r.headers().authorization && !!r.headers().apikey);
    await signInAs(p, role);
    const r = await req; return { authorization: r.headers().authorization!, apikey: r.headers().apikey!, origin: new URL(r.url()).origin };
  };
  const owner = await sessionOf(page, 'owner');
  await page.route('**/rest/v1/lab_values*', async (route) => { if (route.request().method() === 'POST') await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }); else await route.continue(); });
  await pick(page, report());
  await T(page, 'upload-save').click(); await expect(T(page, 'upload-save-failed')).toBeVisible();
  const open = (await documents()).find((d) => d.status === 'uploading')!;
  const row = { document_id: open.id, profile_id: fam.owner.profileId, page_no: 1, raw_text: 'Synthetic 1', value_original: '1', origin: 'parser', verification_status: 'pending' };
  const write = (s: typeof owner) => fetch(`${s.origin}/rest/v1/lab_values`, { method: 'POST', headers: { authorization: s.authorization, apikey: s.apikey, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify(row) });
  for (const role of ['viewer', 'member'] as const) {
    const context = await browser.newContext({ baseURL });
    const res = await write(await sessionOf(await context.newPage(), role));
    expect([401, 403], `${role} is refused`).toContain(res.status);
    await context.close();
  }
  expect(await stored()).toEqual([]);
  expect((await write(owner)).status).toBe(201);
});

test('STORY-108 AC-14 web: with values waiting, "Check them" on Saved opens the page of the report, for the person it was saved for', async ({ page }) => {
  const member = fam.members.member!;
  await signInAs(page, 'owner');
  expect(await startUpload(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '12 Mar 2026' })), member.profileId)).toBe('review');
  await save(page);
  const waiting = (await stored()).filter((r) => r.status === 'pending' && r.profileId === member.profileId).length; expect(waiting).toBeGreaterThan(0);
  await expect(T(page, 'upload-done')).toBeVisible();
  await expect(T(page, 'upload-check-values')).toHaveText(`Check ${waiting} ${waiting === 1 ? 'value' : 'values'}`);
  await T(page, 'upload-check-values').click();
  await expect(T(page, 'check-about')).toContainText(member.name);
  await expect(T(page, 'check-save')).toBeVisible();
});

test('STORY-108 AC-14 web: a member is offered "Check them" for their own report', async ({ page }) => {
  await signInAs(page, 'member');
  expect(await startUpload(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '12 Mar 2026' })), fam.members.member!.profileId)).toBe('review');
  await save(page);
  await T(page, 'upload-check-values').click();
  await expect(T(page, 'check-title')).toContainText('to check');
  await expect(T(page, 'check-save')).toBeVisible();
});
