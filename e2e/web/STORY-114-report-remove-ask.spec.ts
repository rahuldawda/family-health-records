// STORY-114 AC15 (web): the report page's line that says whom to ask to remove a report, with the contact name the build carries. Needs local Supabase. No real data.
// Each role, both ways, is in apps/web/test/STORY-114.report-remove-ask.test.tsx.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { openReports, reportId, reportSql } from './support/reports.ts';

const NAME = process.env.E2E_PRIVACY_CONTACT_NAME ?? '';

test('STORY-114 AC15 the owner reads whom to ask on the report page, above the disclaimer, as plain text', async ({ page }) => {
  requireEnv();
  const fam = await seedFamily(db(), []);
  await db().exec(reportSql({ key: 'ra1', profile: `'${fam.owner.profileId}'`, uploader: `'${fam.owner.userId}'`, date: '2026-06-14', addedAt: '2026-06-15T05:00:00Z' }));
  await signInAs(page, 'owner');
  await openReports(page);
  await page.getByTestId(`reports-row-${reportId('ra1')}`).click();
  const line = page.getByTestId('report-remove-ask');
  await expect(line).toHaveText(`If this report does not belong here, write to ${NAME}, the contact for this app, to have it removed.`);
  await expect(line.locator('a, button')).toHaveCount(0);
});
