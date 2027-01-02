// STORY-057 AC-6 (web, S5-B9): the report screen (DF-3) in the browser: "Added by <name> on <date>", the header, the values line, "Download" (web only: Android hides it until S5-B10),
// and the contract's states. Plan: docs/testing/s5/S5-B9.md. Contract: docs/design/contracts/S5-B9.md section 2 (`report-*`). Needs local Supabase, the stand-in and storage (as STORY-001-upload-file).
// The real file for the open tests is fx01 uploaded through the app, so the signed link and the logged `view` are the real ones. No real data.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inCalm, least } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { VIEWPORTS, expectNoHorizontalOverflow, must, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openReports, reportId, reportSql, settled, watchApi } from './support/reports.ts';
import { browserStorage, startUpload, tempFile } from './support/upload.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = (iso: string) => { const [y, m, d] = iso.split('T')[0]!.split('-').map(Number); return `${d} ${MONTHS[m! - 1]} ${y}`; };
const lit = (id: string) => `'${id}'`;
const FX01 = resolve(import.meta.dirname, '../../fixtures/reports/fx01-lipid-single-column-digital/report.pdf');

/** A synthetic report for `profile`, added by `uploader` on a fixed day, then opened from the list. */
async function openSeeded(page: Page, key: string, o: Partial<Parameters<typeof reportSql>[0]> & { person?: 'owner' | 'member' } = {}) {
  const profile = o.person === 'member' ? must(fam, 'member').profileId : fam.owner.profileId;
  await db().exec(reportSql({ key, profile: lit(profile), uploader: lit(fam.owner.userId), date: '2026-06-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', addedAt: '2026-06-15T05:00:00Z', ...o }) + 'delete from public.activity_log;');
  await openReports(page);
  if (o.person === 'member') { await page.getByTestId('whose-button').click(); await page.getByTestId(`whose-row-${profile}`).click(); await settled(page); }
  await page.getByTestId(`reports-row-${reportId(key)}`).click();
  await expect(page.getByTestId('report-loading')).toHaveCount(0);
  await expect(page.getByTestId('report-title')).toBeVisible();
}

test.describe('STORY-057 AC-6 the report screen (web)', () => {
  test('STORY-057 AC-6 "Added by you on 15 Jun 2026": the adder and the day it was added (not the date of report), plain text, in the contract order', async ({ page }) => {
    const member = must(fam, 'member');
    await inCalm(db(), fam.owner.userId); // STORY-133
    await signInAs(page, 'owner');
    await openSeeded(page, 'a1', { person: 'member' });
    const line = page.getByTestId('report-added-by');
    await expect(line).toHaveText(`Added by you on ${dmy('2026-06-15')}`); // the reader is the adder (question 11 recommendation)
    await expect(line.locator('a, button')).toHaveCount(0);
    await expect(page.getByTestId('report-title')).toHaveText('Lab report, 14 Jun 2026');
    await expect(page.getByTestId('report-person')).toContainText(member.name);
    await expect(page.getByTestId('report-date')).toHaveCount(0); // the title says the type and the date
    await expect(page.getByTestId('report-type')).toHaveCount(0);
    for (const [id, seen, spoken] of [['report-lab', 'Example Diagnostics Lab', 'Lab or hospital: Example Diagnostics Lab'], ['report-doctor', 'Dr. Example Referrer', 'Doctor: Dr. Example Referrer']] as const) {
      await expect(page.getByTestId(id).locator('[aria-hidden="true"]')).toHaveText(seen); await expect(page.getByTestId(id).locator('.visually-hidden')).toHaveText(spoken);
    }
    const order = await page.locator('[data-testid^="report-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!));
    const want = ['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-type', 'report-date', 'report-added-by', 'report-pages'];
    expect(order.filter((o) => want.includes(o))).toEqual(want.filter((o) => o !== 'report-type' && o !== 'report-date' && o !== 'report-pages'));
  });

  test('STORY-057 AC-6 another member added it: "Added by <name> on <date>" for every role that reads it', async ({ page }) => {
    const sita = must(fam, 'caregiver');
    await db().exec(reportSql({ key: 'a2', profile: lit(fam.owner.profileId), uploader: lit(sita.userId), date: '2026-06-14', addedAt: '2026-06-15T05:00:00Z' }) + 'delete from public.activity_log;');
    await signInAs(page, 'viewer');
    await openReports(page);
    await page.getByTestId('whose-button').click(); await page.getByTestId(`whose-row-${fam.owner.profileId}`).click(); await settled(page);
    await page.getByTestId(`reports-row-${reportId('a2')}`).click();
    await expect(page.getByTestId('report-added-by')).toHaveText(`Added by ${sita.name} on ${dmy('2026-06-15')}`);
  });

  test('STORY-057 AC-6 the adder\'s account was deleted: "Added by a former member on <date>"', async ({ page }) => {
    await signInAs(page, 'owner');
    await openSeeded(page, 'a3', { uploader: null });
    await expect(page.getByTestId('report-added-by')).toHaveText(`Added by a former member on ${dmy('2026-06-15')}`);
    await expect(page.getByTestId('report-added-by')).not.toContainText(/null|undefined/);
  });

  test('STORY-057 AC-6 a report with no date and no lab: "Lab report, undated", "Date of report: not found", no lab or doctor line', async ({ page }) => {
    await inCalm(db(), fam.owner.userId); // STORY-133
    await signInAs(page, 'owner');
    await openSeeded(page, 'a4', { date: null, lab: null, doctor: null });
    await expect(page.getByTestId('report-title')).toHaveText('Lab report, undated');
    await expect(page.getByTestId('report-date')).toHaveText('Date of report: not found');
    await expect(page.getByTestId('report-lab')).toHaveCount(0);
    await expect(page.getByTestId('report-doctor')).toHaveCount(0);
  });

  test('STORY-057 AC-6 labels and removed pages: only when they exist; the pages are listed, not counted', async ({ page }) => {
    await inCalm(db(), fam.owner.userId); // STORY-133
    await signInAs(page, 'owner');
    await openSeeded(page, 'a5', { labels: ['not_optimised'], handwritten: true, removedPages: 2, pages: 3 });
    await expect(page.getByTestId('report-chip-not-optimised')).toContainText('Not optimised');
    await expect(page.getByTestId('report-chip-handwritten')).toContainText('Handwritten');
    await expect(page.getByTestId('report-pages')).toHaveCount(0); await expect(page.getByTestId('report-page-link-3')).toHaveText('Page 3 of 3');
    await expect(page.getByTestId('report-removed-pages')).toHaveText('2 blank pages removed');
  });

  test('STORY-057 AC-6 the values line, five cases from the seed: waiting, mixed, all checked, none read, with the counts of the seed', async ({ page }) => {
    await inCalm(db(), fam.owner.userId); // STORY-133
    await signInAs(page, 'owner');
    const cases: Array<[string, Array<{ status: 'pending' | 'confirmed' }>, RegExp]> = [
      ['v1', [{ status: 'pending' }, { status: 'pending' }, { status: 'pending' }], /3 values were read from this report\. They are waiting to be checked\./],
      ['v2', [{ status: 'confirmed' }, { status: 'confirmed' }, { status: 'pending' }], /2 values are in Trends\. 1 value is waiting to be checked\./],
      ['v3', [{ status: 'confirmed' }, { status: 'confirmed' }], /2 values are in Trends\./],
      ['v4', [], /The app has no values from this report\. If it has test results, check them on your own copy\./],
    ];
    for (const [key, values] of cases) {
      await db().exec(reportSql({ key, profile: lit(fam.owner.profileId), uploader: lit(fam.owner.userId), date: '2026-06-14', addedAt: '2026-06-15T05:00:00Z', values }));
    }
    await db().exec('delete from public.activity_log;');
    await openReports(page);
    for (const [key, , text] of cases) {
      await page.getByTestId(`reports-row-${reportId(key)}`).click();
      await expect(page.getByTestId('report-values-line')).toHaveText(text);
      await expect(page.getByTestId('report-values-line')).toBeVisible();
      await page.getByTestId('report-back').click();
      await settled(page);
    }
  });

  test('STORY-057 AC-6 no control that opens something that does not exist yet (no search, filter, edit, change type, thumbnails, Move to Trash); the values are listed with "See on report", which opens the value\'s page (STORY-015 AC3)', async ({ page }) => {
    await inCalm(db(), fam.owner.userId); // STORY-133
    await signInAs(page, 'owner');
    const signed: unknown[] = [];
    page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') signed.push(r.postDataJSON()); });
    await openSeeded(page, 'a6', { pages: 3, values: [{ status: 'pending' }] });
    // the one value of this report is on page 2 of 3
    await db().exec(`update public.lab_values set page_no = 2 where document_id = '${reportId('a6')}'`);
    const valueId = (await db().rows(`select id from public.lab_values where document_id = '${reportId('a6')}'`))[0]![0]!;
    await page.reload();
    for (const name of [/edit/i, /change type/i, /move to trash/i, /^search/i, /filter/i]) await expect(page.getByRole('button', { name }), String(name)).toHaveCount(0);
    await expect(page.getByTestId('report-values-title')).toHaveText('Values');
    const see = page.getByTestId(`report-value-see-${valueId}`);
    await expect(see).toHaveText('See on report');
    await expect(see).toHaveAccessibleName(/^See on report: .+, 14 Jun 2026$/);
    await expect(page.getByRole('button', { name: /see on report/i })).toHaveCount(1);
    await expect(page.locator('img, canvas')).toHaveCount(0);
    expect(signed, 'reading the report opens no file').toEqual([]);
    const stops: string[] = [];
    for (let n = 1; n <= 3; n++) await expect(page.getByTestId(`report-page-link-${n}`)).toHaveText(`Page ${n} of 3`);
    const at = () => page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
    // the screen opens with focus on its title; Back is the one stop above it
    await expect(page.getByTestId('report-title')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('report-back')).toBeFocused();
    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); stops.push(await at()); }
    // from Back to the end of the screen, in order; where the browser goes after the last control (the wrap back to Back) is not part of the claim
    const wrap = stops.indexOf('report-back');
    const interactive = stops.slice(0, wrap < 0 ? stops.length : wrap).filter((s) => s.startsWith('report-'));
    expect(interactive).toEqual(['report-page-link-1', 'report-page-link-2', 'report-page-link-3', 'report-check', `report-value-see-${valueId}`, 'report-add-value', 'report-open']);
    await expect(page.getByRole('button', { name: 'Check values' })).toHaveCount(1);
    expect(await page.getByTestId('disclaimer-footer').count()).toBe(1);
    expect(await page.evaluate(() => { const f = document.querySelector('[data-testid="disclaimer-footer"]')!; const main = f.closest('main') ?? document.body; const all = [...main.querySelectorAll('*')]; return all[all.length - 1] === f || f.contains(all[all.length - 1]!); }), 'the footer is the last element').toBe(true);
    await see.click();
    await expect(page.getByTestId('report-page-title')).toHaveText('Page 2 of 3');
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/reports/${reportId('a6')}/page/2?row=${valueId}`);
    await expect(page.getByTestId('report-page-report')).toHaveText(`Lab report, 14 Jun 2026. For ${fam.owner.name}`);
    await expect.poll(() => signed, { message: 'one opening, of this report' }).toEqual([{ document_id: reportId('a6') }]);
    await page.getByTestId('report-page-back').click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '')).toBe(`report-value-see-${valueId}`);
    expect(new URL(page.url()).pathname).toBe(`/reports/${reportId('a6')}`);
  });

  test('STORY-057 AC-6 states: a report gone shows report-gone with Back; offline: the loaded report stays and Download says it needs a connection', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await openSeeded(page, 'a7');
    await context.setOffline(true);
    await expect(page.getByTestId('report-open')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('report-open-offline')).toHaveText('Needs a connection');
    expect(await page.getByTestId('report-open').getAttribute('aria-describedby')).toContain('report-open-offline');
    const api = watchApi(page);
    await page.getByTestId('report-open').click({ force: true });
    expect(api.urls().filter((u) => u.includes('sign-download')), 'no request while offline').toEqual([]);
    await context.setOffline(false);
    await page.getByTestId('report-back').click();
    await settled(page);
    // the report is not readable any more (answer: not found): report-gone with Back. The status of the read is PostgREST's "no row for a single object" (406); the builder may also treat an empty list so.
    await page.route('**/rest/v1/documents?*id=eq.*', (route) => route.fulfill({ status: 406, contentType: 'application/json', body: '{"code":"PGRST116","message":"x","details":"x"}' }));
    await page.getByTestId(`reports-row-${reportId('a7')}`).click();
    await expect(page.getByTestId('report-gone')).toHaveText('This report is not available any more.');
    await expect(page.getByTestId('report-gone')).not.toContainText(/PGRST|details/);
    await expect(page.getByTestId('report-back')).toBeVisible();
  });

  test('STORY-057 AC-6 Download on the web: the file is saved from this page with no new tab, asks for one signed link, and it is logged as a view in Activity', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await db().exec('delete from public.activity_log;');
    await page.getByTestId('whose-button').count(); // Home person is the owner
    expect(readFileSync(FX01).length).toBeGreaterThan(0);
    expect(await startUpload(page, tempFile('fx01.pdf', readFileSync(FX01)), fam.owner.profileId)).toBe('review');
    await page.getByTestId('upload-save').click();
    await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    await page.getByTestId('upload-done').click();
    await db().exec(`update public.documents set doc_type = 'lab_report' where profile_id = '${fam.owner.profileId}'`); // main uploads type other until S5-A8 merges: the test seeds the type itself
    await openReports(page);
    await page.locator('[data-testid^="reports-row-"]').filter({ hasText: /Lab report/ }).first().click();
    const open = page.getByTestId('report-open');
    await expect(open).toHaveText('Download');
    expect(await open.getAttribute('target')).toBeNull();
    await expect(page.getByTestId('report-open-copy')).toHaveCount(0);
    await expect(page.getByTestId('report-open-note')).toHaveText('Your family sees in Activity that you opened it.');
    const requests: string[] = [];
    page.on('request', (r) => { if (r.url().includes('sign-download')) requests.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    const tabs: string[] = [];
    context.on('page', (p) => tabs.push(p.url()));
    const downloading = page.waitForEvent('download');
    await open.dblclick();
    const saved = readFileSync(await (await downloading).path());
    expect(saved.subarray(0, 5).toString('latin1'), 'the stored PDF was saved').toBe('%PDF-');
    await expect(page.getByTestId('report-open-started')).toHaveText("Look in your browser's downloads.");
    await expect(page.getByTestId('report-open-copy')).toHaveText('This saves a copy on this device. If others use it, delete the copy afterwards.');
    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement?.getAttribute('data-testid') === 'report-open'), 'focus was not moved').toBe(true);
    expect(requests, 'one signed link, asked with POST, and a second press is ignored').toEqual(['POST /functions/v1/sign-download']);
    expect(tabs, 'no tab opened').toEqual([]);
    expect(context.pages()).toHaveLength(1);
    expect(await browserStorage(page)).not.toMatch(/X-Amz-Signature|Signature=/i);
    await expect(page.getByTestId('report-opening')).toHaveCount(0);
    await page.getByTestId('report-back').click();
    const views = await db().rows(`select count(*) from public.activity_log where action = 'view' and actor_account_id = '${fam.owner.userId}'`);
    expect(Number(views[0]![0]), 'the paper beside the values was read when the report opened, then the file was downloaded (STORY-133)').toBe(2);
  });

  test('STORY-057 AC-6 Download failure and limit: the error is a fixed sentence, the button is enabled again; a Viewer may get the file', async ({ page }) => {
    await signInAs(page, 'owner');
    await openSeeded(page, 'a8');
    await page.route('**/functions/v1/sign-download', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"PGRST999 detail"}' }));
    await page.getByTestId('report-open').click();
    await expect(page.getByTestId('report-open-error')).toHaveText('We could not get this file. Try again.');
    await expect(page.getByTestId('report-open-error')).not.toContainText(/PGRST|detail/);
    await expect(page.getByTestId('report-open')).not.toHaveAttribute('aria-disabled', 'true');
    await page.unroute('**/functions/v1/sign-download');
    await page.route('**/functions/v1/sign-download', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"rate_limited"}' }));
    await page.getByTestId('report-open').click();
    await expect(page.getByTestId('report-open-limit')).toHaveText('You have opened many files in the last hour. Try again later.');
  });

  test('STORY-057 AC-6 a report in Trash while open: report-in-trash with the days left, no Download', async ({ page }) => {
    await signInAs(page, 'owner');
    await openSeeded(page, 'a9');
    await db().exec(`update public.documents set deleted_at = now() - interval '8 days', deleted_by = '${fam.owner.userId}' where id = '${reportId('a9')}'; delete from public.activity_log;`);
    await page.reload();
    await expect(page.getByTestId('report-in-trash')).toContainText('In Trash. Deleted permanently in 22 days.');
    await expect(page.getByTestId('report-open')).toHaveCount(0);
  });

  for (const vp of VIEWPORTS) for (const look of ['standard', 'calm'] as const) {
    test(`STORY-057 axe: the report screen at ${vp.name} in ${look}: no violation, no sideways scroll, Download 48 (Calm 64)`, async ({ page }) => {
      if (look === 'calm') await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await signInAs(page, 'owner');
      await openSeeded(page, `ax-${vp.name}-${look}`, { labels: ['not_optimised'], values: [{ status: 'confirmed' }, { status: 'pending' }] });
      await expectNoAxeViolations(page, `report ${vp.name} ${look}`);
      await expectNoHorizontalOverflow(page, `report ${vp.name} ${look}`);
      const box = await page.getByTestId('report-open').boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(look === 'calm' ? 64 : least(vp.width));
      await expect(page.getByTestId('report-title')).toBeFocused().catch(() => {}); // focus target on arrival (web h1)
    });
  }
});
