// STORY-087 AC11 (web): "Last export" counts a saved export only. An export that was started and failed must not look like a copy that exists. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openExport, openPrivacy, seedExportWorld, startAndDownload } from './support/export-world.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(120_000); });

const entries = async (action: 'export' | 'export_saved') => (await db().rows(`select 1 from public.activity_log where action = '${action}'`)).length;

test('STORY-087 AC11 an export that failed leaves no "Last export" on the next visit; one that was saved does', async ({ page }) => {
  await seedExportWorld(db());
  await signInAs(page, 'owner');
  await openPrivacy(page);
  await openExport(page, 'family');
  await expect(page.getByText('No saved export in the last 12 months.')).toBeVisible();

  // the server refuses the links to the files: the export was started, and there is no file
  await page.route('**/functions/v1/sign-export', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.getByTestId('export-start').click();
  await expect(page.getByTestId('export-error')).toBeVisible();
  expect(await entries('export'), 'the start is logged').toBe(1);
  expect(await entries('export_saved'), 'no file, no entry').toBe(0);
  await page.unroute('**/functions/v1/sign-export');

  await page.goto('/');
  await openPrivacy(page);
  const lastRead = page.waitForResponse((r) => r.url().includes('/rest/v1/activity_log') && r.url().includes('export_saved'));
  await openExport(page, 'family');
  expect(await (await lastRead).json()).toEqual([]);
  await expect(page.getByText('No saved export in the last 12 months.')).toBeVisible();
  await expect(page.getByTestId('export-last')).toHaveCount(0);

  await startAndDownload(page);
  await expect(page.getByTestId('export-done')).toBeVisible();
  await expect.poll(() => entries('export_saved'), 'told after the file is saved; the page does not wait for it').toBe(1);
  await page.goto('/');
  await openPrivacy(page);
  await openExport(page, 'family');
  await expect(page.getByTestId('export-last')).toContainText('Last export');
});
