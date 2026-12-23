// STORY-025 AC-5 (web, S5-B9 design round): Back from a report keeps the pages the person loaded and returns focus to the row; "Go to year" on a loaded year takes no report away.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs, type Family } from './support/family.ts';
import { openReports, reportId, reportSql, rowOrder, seedMany, seedYears, settled } from './support/reports.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

test.describe('STORY-025 Back and Go to year keep the list (web)', () => {
  test('STORY-025 AC-5 after "Show older reports", opening a row of page 2 and pressing Back shows the loaded pages again with focus on that row', async ({ page }) => {
    await seedMany(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    await page.getByTestId('reports-older').click();
    await expect.poll(async () => (await rowOrder(page)).length).toBe(100);
    const id = (await rowOrder(page))[70]!;
    await page.getByTestId(`reports-row-${id}`).click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await page.getByTestId('report-back').click();
    await expect(page.getByTestId(`reports-row-${id}`)).toBeFocused();
    expect((await rowOrder(page)).length).toBe(100);
  });

  test('STORY-025 AC-5 "Go to year" on a year that is already loaded keeps every loaded report', async ({ page }) => {
    await seedMany(db(), fam.owner);
    await page.setViewportSize({ width: 360, height: 740 });
    await signInAs(page, 'owner');
    await openReports(page);
    await page.getByTestId('reports-older').click();
    await page.getByTestId('reports-older').click();
    await expect.poll(async () => (await rowOrder(page)).length).toBe(121);
    await page.getByTestId('reports-go-year').click();
    await page.getByTestId('reports-years-option-2025').click();
    await expect(page.getByTestId('reports-year-2025')).toBeFocused();
    expect((await rowOrder(page)).length).toBe(121);
  });

  test('STORY-025 AC-5 a report added meanwhile shows after Home and back to Reports (the list is kept only on Back from a report)', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    expect((await rowOrder(page)).length).toBe(7);
    await page.getByTestId('nav-home').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await db().exec(reportSql({ key: 'added-later', profile: `'${fam.owner.profileId}'`, uploader: `'${fam.owner.userId}'`, date: '2026-09-01', addedAt: '2026-12-20T05:00:00Z' }) + 'delete from public.activity_log;');
    await page.getByTestId('nav-reports').click();
    await settled(page);
    expect((await rowOrder(page)).length).toBe(8);
    await expect(page.getByTestId(`reports-row-${reportId('added-later')}`)).toBeVisible();
  });

  test('STORY-025 AC-5 leaving a report by the navigation bar (not Back): a report added meanwhile shows when Reports opens again, with focus at the top', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    const first = (await rowOrder(page))[2]!;
    await page.getByTestId(`reports-row-${first}`).click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await page.getByTestId('nav-home').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await db().exec(reportSql({ key: 'added-nav', profile: `'${fam.owner.profileId}'`, uploader: `'${fam.owner.userId}'`, date: '2026-09-02', addedAt: '2026-12-20T05:00:00Z' }) + 'delete from public.activity_log;');
    await page.getByTestId('nav-reports').click();
    await settled(page);
    await expect(page.getByTestId(`reports-row-${reportId('added-nav')}`)).toBeVisible();
    expect((await rowOrder(page)).length).toBe(8);
    await expect(page.getByTestId('reports-title')).toBeFocused();
  });

  test('STORY-025 AC-5 open a report, Home by the nav, the browser Back to the report, then Reports by the nav: the list is read again', async ({ page }) => {
    await seedYears(db(), fam.owner);
    await signInAs(page, 'owner');
    await openReports(page);
    const first = (await rowOrder(page))[2]!;
    await page.getByTestId(`reports-row-${first}`).click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await page.getByTestId('nav-home').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await db().exec(reportSql({ key: 'added-back', profile: `'${fam.owner.profileId}'`, uploader: `'${fam.owner.userId}'`, date: '2026-09-03', addedAt: '2026-12-20T05:00:00Z' }) + 'delete from public.activity_log;');
    await page.getByTestId('nav-reports').click();
    await settled(page);
    await expect(page.getByTestId(`reports-row-${reportId('added-back')}`)).toBeVisible();
    await expect(page.getByTestId('reports-title')).toBeFocused();
  });
});
