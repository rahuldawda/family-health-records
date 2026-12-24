// STORY-057 AC5 (web): the report screen shows "update the app" for a stored file of a version this build does not know, asks for no signed link and no file, and Back returns to the list.
// The database holds only version 0 (a check constraint), so the report's own read is rewritten on the way to the page. Needs local Supabase. Synthetic data only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { must, seedFamily, signInAs, type Family } from './support/family.ts';
import { openReports, reportId, reportSql, settled } from './support/reports.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['member']); });
const lit = (id: string) => `'${id}'`;

async function seedUnknownVersion(page: Page): Promise<string[]> {
  await db().exec(reportSql({ key: 'u1', profile: lit(fam.owner.profileId), uploader: lit(must(fam, 'member').userId), date: '2026-06-14', lab: 'Example Diagnostics Lab', addedAt: '2026-06-15T05:00:00Z' }) + 'delete from public.activity_log;');
  await page.route((url) => url.pathname.endsWith('/rest/v1/documents') && url.searchParams.get('id')?.startsWith('eq.') === true, async (route) => {
    const response = await route.fetch();
    const rows = (await response.json()) as Record<string, unknown>[];
    await route.fulfill({ response, json: rows.map((r) => ({ ...r, encryption_version: 1 })) });
  });
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  await signInAs(page, 'owner');
  await openReports(page);
  await page.getByTestId(`reports-row-${reportId('u1')}`).click();
  await expect(page.getByTestId('document-update-app')).toBeVisible();
  return requests;
}

test('STORY-057 AC5 an unknown version: the report title, the message, "Reload page" and "Back"; no signed link and no file is asked for; Back returns to the list', async ({ page }) => {
  const requests = await seedUnknownVersion(page);
  await expect(page.getByTestId('report-title')).toHaveText('Lab report, 14 Jun 2026');
  await expect(page.getByTestId('document-update-app')).toContainText('This report was saved with a newer version of the app. Reload this page to get the newest version, then open the report again.');
  await expect(page.getByTestId('document-reload')).toHaveText('Reload page');
  for (const id of ['report-back', 'report-open', 'report-person', 'report-lab', 'report-values-line']) await expect(page.getByTestId(id), id).toHaveCount(0);
  await expectNoAxeViolations(page, 'the report screen, update the app');
  await page.getByTestId('document-back').click();
  await settled(page);
  await expect(page.getByTestId(`reports-row-${reportId('u1')}`)).toBeVisible();
  expect(requests.filter((u) => u.includes('sign-download') || u.includes('/storage/v1/'))).toEqual([]);
  expect(page.context().pages()).toHaveLength(1);
});

test('STORY-057 AC5 an unknown version: the page view says the same and asks for no signed link and no file', async ({ page }) => {
  const requests = await seedUnknownVersion(page);
  // the address of page 1, inside the signed-in app (no reload)
  await page.evaluate((id) => { history.pushState(null, '', `/reports/${id}/page/1`); dispatchEvent(new PopStateEvent('popstate')); }, reportId('u1'));
  await expect(page.getByTestId('report-page-title')).toBeVisible();
  await expect(page.getByTestId('document-update-app')).toContainText('This report was saved with a newer version of the app.');
  expect(requests.filter((u) => u.includes('sign-download') || u.includes('/storage/v1/'))).toEqual([]);
});
