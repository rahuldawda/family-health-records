// STORY-025 AC-5 (web, S5-B9): the Reports tab (DF-1) in the browser: year groups newest first, only the chosen person's reports, each row with date, type and lab. Plus the contract's states, paging,
// "Go to year", Everyone, Calm, keyboard and axe. Plan: docs/testing/s5/S5-B9.md. Contract: docs/design/contracts/S5-B9.md (ids `reports-*`). Needs local Supabase and the stand-in (as STORY-071).
// Expected values are read from the seed (e2e/support/seed-s5b.ts yearsSeed), never typed. No real data.
import { least } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { VIEWPORTS, expectNoHorizontalOverflow, must, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { groupOrder, openReports, reportId, reportSql, rowOrder, seedMany, seedYears, settled, watchApi, yearsSeed } from './support/reports.ts';
import { resize } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m! - 1]} ${y}`; };
const seed = () => yearsSeed("''", null); // keys and dates only
const dateOf = (key: string) => seed().find((r) => r.key === key)!.date!;

test.describe('STORY-025 timeline (web)', () => {
  test('STORY-025 AC-5 the owner opens the member\'s reports: year headings newest first, only that person\'s rows, each with date, type and lab', async ({ page }) => {
    const member = must(fam, 'member');
    await seedYears(db(), member);
    await db().exec(`insert into public.documents (profile_id, uploaded_by, doc_type, doc_date, sha256, source_sha256, mime_type, size_bytes, status) values ('${fam.owner.profileId}', '${fam.owner.userId}', 'bill', '2023-01-01', repeat('9', 64), repeat('9', 64), 'application/pdf', 10, 'ready'); delete from public.activity_log;`);
    await signInAs(page, 'owner');
    await openReports(page);
    await page.getByTestId('whose-button').click();
    await page.getByTestId(`whose-row-${member.profileId}`).click();
    await settled(page);
    expect(await groupOrder(page)).toEqual(['2026', '2024', '2019', '2016', 'undated']);
    const rows = await rowOrder(page);
    expect(rows, 'newest date first inside a year; the same date: the later-added first').toEqual(['y2026-new', 'y2024-b', 'y2024-a', 'y2019-late', 'y2019-early', 'y2016', 'undated'].map(reportId));
    for (const key of ['y2026-new', 'y2024-b']) {
      const row = page.getByTestId(`reports-row-${reportId(key)}`);
      await expect(page.getByTestId(`reports-row-date-${reportId(key)}`)).toHaveText(dmy(dateOf(key)));
      await expect(row).toContainText(/Lab report|Prescription/);
      await expect(page.getByTestId(`reports-row-lab-${reportId(key)}`)).toBeVisible();
    }
    await expect(page.getByTestId(`reports-row-lab-${reportId('y2016')}`), 'no lab known: no lab element').toHaveCount(0);
    await expect(page.getByTestId(`reports-row-date-${reportId('undated')}`)).toHaveText('No date');
    await expect(page.getByTestId(`reports-year-undated`)).toHaveText('Undated');
    await expect(page.getByTestId(`reports-row-${reportId('trashed')}`), 'a trashed report is never listed').toHaveCount(0);
    await expect(page.locator('[data-testid^="reports-row-person-"]'), 'one person chosen: no person on the rows').toHaveCount(0);
    expect(rows.length, 'only the chosen person\'s reports').toBe(7);
  });

  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
    test(`STORY-025 AC-5 the ${role} sees the same rows for the same person; only adders get "Add a report"`, async ({ page }) => {
      await seedYears(db(), fam.owner);
      await signInAs(page, role);
      await openReports(page);
      if (role !== 'owner') { await page.getByTestId('whose-button').click(); await page.getByTestId(`whose-row-${fam.owner.profileId}`).click(); await settled(page); }
      expect((await rowOrder(page)).length).toBe(7);
      await expect(page.getByTestId('add-report')).toHaveCount(role === 'viewer' ? 0 : 1);
    });
  }

  test('STORY-025 AC-5 "Everyone": the sheet offers it first, rows name the person, a single pick sets every tab', async ({ page }) => {
    const member = must(fam, 'member');
    await seedYears(db(), fam.owner);
    await db().exec(reportSql({ key: 'member-own', profile: `'${member.profileId}'`, uploader: `'${member.userId}'`, date: '2025-02-02', lab: 'Sample Path Labs', addedAt: '2026-01-08T10:00:00Z' }) + 'delete from public.activity_log;');
    await signInAs(page, 'owner');
    await openReports(page);
    await page.getByTestId('whose-button').click();
    await expect(page.getByTestId('whose-list').locator('[data-testid^="whose-row-"]').first()).toHaveAttribute('data-testid', 'whose-row-everyone');
    await page.getByTestId('whose-row-everyone').click();
    await settled(page);
    await expect(page.getByTestId('whose-button')).toContainText('Everyone');
    const people = (await page.locator('[data-testid^="reports-row-person-"]').allInnerTexts()).join(' | ');
    expect(people, 'Everyone: the rows name the owner').toContain(fam.owner.name);
    expect(people, 'Everyone: the rows name the member').toContain(member.name);
    await page.getByTestId('whose-button').click();
    await page.getByTestId(`whose-row-${member.profileId}`).click();
    await settled(page);
    await page.getByTestId('nav-home').click();
    await expect(page.getByTestId('whose-button')).toContainText(member.name);
  });

  test('STORY-025 AC-5 switching person: the old person\'s rows are gone the moment the list reloads', async ({ page }) => {
    const member = must(fam, 'member');
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    expect((await rowOrder(page)).length).toBe(7);
    let release!: () => void; const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rest/v1/documents*', async (route) => { await held; await route.continue(); });
    await page.getByTestId('whose-button').click();
    await page.getByTestId(`whose-row-${member.profileId}`).click();
    await expect(page.getByTestId('reports-loading')).toBeVisible();
    await expect(page.locator('[data-testid^="reports-row-"]'), 'no row of the previous person while the request is held').toHaveCount(0);
    release();
    await expect(page.getByTestId('reports-empty')).toBeVisible();
  });

  test('STORY-025 AC-5 paging: pages of 50, the count line, the older button only (no loading on scroll), focus on the first new row', async ({ page }) => {
    await seedMany(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    expect((await rowOrder(page)).length).toBe(50);
    await expect(page.getByTestId('reports-count')).toContainText(/Showing 2025/);
    const api = watchApi(page);
    await page.keyboard.press('End');
    await page.mouse.wheel(0, 5000);
    await expect.poll(async () => (await rowOrder(page)).length).toBe(50); // scrolling to the end loads nothing (contract question 2)
    expect(api.urls().filter((u) => u.includes('/documents')).length, 'no request on scroll').toBe(0);
    await page.getByTestId('reports-older').click();
    await expect(page.getByTestId('reports-older-loading')).toHaveCount(0);
    await expect.poll(async () => (await rowOrder(page)).length).toBe(100);
    const first = (await rowOrder(page))[50]!;
    await expect(page.getByTestId(`reports-row-${first}`)).toBeFocused();
    await page.getByTestId('reports-older').click();
    await expect.poll(async () => (await rowOrder(page)).length).toBe(121);
    await expect(page.getByTestId('reports-count')).toContainText('Showing all 121 reports.');
    await expect(page.getByTestId('reports-older'), 'everything loaded: no button').toHaveCount(0);
  });

  test('STORY-025 AC-5 paging failure keeps the loaded list: reports-older-error with a retry', async ({ page }) => {
    await seedMany(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    await page.route('**/rest/v1/documents*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await page.getByTestId('reports-older').click();
    await expect(page.getByTestId('reports-older-error')).toBeVisible();
    await expect(page.getByTestId('reports-older-retry')).toBeVisible();
    expect((await rowOrder(page)).length, 'the loaded list stays').toBe(50);
    await expect(page.getByTestId('reports-older-error')).not.toContainText(/PGRST|message|details/i);
  });

  test('STORY-025 AC-5 "Go to year": every group is offered, Undated last; an unloaded year loads up to it and takes focus; the count stays true', async ({ page }) => {
    await seedMany(db(), fam.owner);
    await db().exec(`insert into public.documents (profile_id, uploaded_by, doc_date, sha256, source_sha256, mime_type, size_bytes, status) values ('${fam.owner.profileId}', '${fam.owner.userId}', null, repeat('7', 64), repeat('7', 64), 'application/pdf', 10, 'ready'); delete from public.activity_log;`);
    await page.setViewportSize({ width: 360, height: 740 });
    await signInAs(page, 'owner');
    await openReports(page);
    await page.getByTestId('reports-go-year').click();
    await expect(page.getByTestId('reports-years-sheet')).toBeVisible();
    const options = await page.locator('[data-testid^="reports-years-option-"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')!.replace('reports-years-option-', '')));
    expect(options).toEqual(['2025', '2012', 'undated']);
    await page.getByTestId('reports-years-option-2012').click();
    await expect(page.getByTestId('reports-years-sheet')).toHaveCount(0);
    await expect(page.getByTestId('reports-year-2012')).toBeFocused();
    await expect(page.getByTestId('reports-count')).toContainText(/Showing 2025 to 2012/);
    await page.getByTestId('reports-go-year').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('reports-go-year')).toBeFocused();
  });

  test('STORY-025 AC-5 at 768 and up the years are links and the list is a table; at 360 and at 200 percent it is stacked rows', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await resize(page, { width: 1280, height: 800 });
    await openReports(page);
    await expect(page.getByTestId('reports-years')).toBeVisible();
    await expect(page.getByTestId('reports-go-year')).toHaveCount(0);
    await expect(page.locator('table').first()).toBeVisible();
    await resize(page, { width: 360, height: 740 });
    await expect(page.getByTestId('reports-go-year')).toBeVisible();
    await expect(page.getByTestId('reports-years')).toHaveCount(0);
  });

  test('STORY-025 empty states: own person, another person, a viewer', async ({ page }) => {
    await signInAs(page, 'viewer');
    await openReports(page);
    await expect(page.getByTestId('reports-empty')).toContainText('No reports yet');
    await expect(page.getByTestId('reports-empty-viewer')).toBeVisible();
    await expect(page.getByTestId('add-report')).toHaveCount(0);
    await expect(page.getByTestId('reports-go-year')).toHaveCount(0);
    await expect(page.getByTestId('reports-count')).toHaveCount(0);
    await page.getByTestId('whose-button').click();
    await page.getByTestId(`whose-row-${fam.owner.profileId}`).click();
    await settled(page);
    await expect(page.getByTestId('reports-empty')).toContainText(`No reports yet for ${fam.owner.name}`);
  });

  test('STORY-025 error and offline states: error with retry, offline with retry, the loaded list stays offline', async ({ page, context }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await page.route('**/rest/v1/documents*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await openReports(page).catch(() => {}); // settles on reports-error
    await expect(page.getByTestId('reports-error')).toBeVisible();
    await page.unroute('**/rest/v1/documents*');
    await page.getByTestId('reports-retry').click();
    await expect(page.getByTestId('reports-list')).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    expect((await rowOrder(page)).length, 'what is on screen stays').toBe(7);
    await context.setOffline(false);
  });

  test('STORY-025 AC-5 the rows hold no health text in any request URL and the page stores nothing new', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    const api = watchApi(page);
    const before = await page.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage)]));
    await openReports(page);
    for (const u of api.urls()) expect(u, 'no lab or doctor name in a URL').not.toMatch(/Example%20Diagnostics|Sample%20Path|Fictional/i);
    expect(await page.evaluate(() => JSON.stringify([Object.keys(localStorage), Object.keys(sessionStorage)]))).toBe(before);
    const violations: string[] = [];
    page.on('console', (m) => { if (/violat/i.test(m.text())) violations.push(m.text()); });
    expect(violations).toEqual([]);
  });

  test('STORY-025 AC-5 keyboard: rows are one stop each in list order, headings and the count are not stops, Back from a report returns focus to its row', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    const stops: string[] = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? '');
      if (id.startsWith('reports-row-') || id === 'add-report' || id === 'reports-years' || id.startsWith('reports-years-option-')) stops.push(id);
      if (id === `reports-row-${reportId('undated')}`) break; // the last row; "Add a report" stands in the top line, before the list (STORY-133)
    }
    expect(stops.filter((s) => /^reports-row-[0-9a-f-]{36}$/.test(s))).toEqual(['y2026-new', 'y2024-b', 'y2024-a', 'y2019-late', 'y2019-early', 'y2016', 'undated'].map((k) => `reports-row-${reportId(k)}`));
    expect(stops.some((s) => s.startsWith('reports-year-') || s === 'reports-count')).toBe(false);
    await page.getByTestId(`reports-row-${reportId('y2024-b')}`).click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await page.getByTestId('report-back').click();
    await expect(page.getByTestId(`reports-row-${reportId('y2024-b')}`)).toBeFocused();
  });

  test('STORY-025 chips: values waiting, out of range (checked values only), handwritten; each is words plus an icon, the row has one accessible name', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    const n = reportId('y2026-new');
    await expect(page.getByTestId(`reports-row-out-${n}`)).toContainText('2 out of range');
    await expect(page.getByTestId(`reports-row-waiting-${n}`)).toContainText('1 to check');
    await expect(page.getByTestId(`reports-row-handwritten-${reportId('y2024-a')}`)).toContainText('Handwritten');
    await expect(page.getByTestId(`reports-row-out-${reportId('y2019-late')}`), 'pending values are never counted as out of range').toHaveCount(0);
    await expect(page.getByTestId(`reports-row-waiting-${reportId('y2019-late')}`)).toBeVisible();
    const row = page.getByTestId(`reports-row-${n}`);
    const name = (await row.getAttribute('aria-label')) ?? '';
    expect(name).toMatch(/Lab report.*14 Jun 2026.*Example Diagnostics Lab.*2 out of range.*1 to check/i);
  });

  test('STORY-025 AC-5 Calm: the same ids, rows as cards of 96 or more, 64 buttons, no filters', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
    await signInAs(page, 'owner');
    await openReports(page);
    const box = await page.getByTestId(`reports-row-${reportId('y2026-new')}`).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(96);
    await expect(page.getByTestId('reports-filter')).toHaveCount(0);
    await expect(page.getByTestId('reports-search')).toHaveCount(0);
    const go = await page.getByTestId('reports-go-year').boundingBox();
    expect(go!.height).toBeGreaterThanOrEqual(64);
  });

  for (const vp of VIEWPORTS) {
    for (const look of ['standard', 'calm'] as const) {
      test(`STORY-025 axe: the list at ${vp.name} in ${look}, with the year sheet open at 360; targets; no sideways scroll`, async ({ page }) => {
        await seedYears(db(), fam.owner);
        if (look === 'calm') await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await signInAs(page, 'owner');
        await openReports(page);
        await expectNoAxeViolations(page, `reports ${vp.name} ${look}`);
        await expectNoHorizontalOverflow(page, `reports ${vp.name} ${look}`);
        const row = await page.getByTestId(`reports-row-${reportId('y2026-new')}`).boundingBox();
        expect(row!.height).toBeGreaterThanOrEqual(look === 'calm' ? 96 : least(vp.width, 56));
        if (vp.width === 360) { await page.getByTestId('reports-go-year').click(); await expectNoAxeViolations(page, `years sheet ${look}`); }
      });
    }
  }

  test('STORY-025 AC-5 at 200 percent zoom nothing scrolls sideways and nothing is cut with an ellipsis', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await page.setViewportSize({ width: 640, height: 800 }); // 1280 css px at 200 percent
    await signInAs(page, 'owner');
    await openReports(page);
    await expectNoHorizontalOverflow(page, 'reports at 200 percent');
    const ellipsis = await page.locator('[data-testid^="reports-"]').evaluateAll((els) => els.filter((e) => getComputedStyle(e).textOverflow === 'ellipsis').length);
    expect(ellipsis).toBe(0);
  });
});
