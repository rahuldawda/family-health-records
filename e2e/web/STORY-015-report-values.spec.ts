// STORY-015 AC3 (S5-B10): "See on report" from a report's values and from a chart, for every role, with one opening of the file for each visit. Developer spec. Synthetic people only.
import { afterBack, seeButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';
import { expectTabState, openDetails, openTest, openTrends } from './support/trends.ts';

const signs = (page: Page): string[] => {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') seen.push(r.url()); });
  return seen;
};
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '');
/** The framed row is inside the page's own box. */
async function rowShown(page: Page): Promise<void> {
  await expect(T(page, 'page-highlight')).toBeVisible();
  await expect.poll(() => T(page, 'report-page-region').evaluate((r) => {
    const a = r.getBoundingClientRect(); const b = r.querySelector('.page-highlight')!.getBoundingClientRect();
    return b.top >= a.top - 1 && b.bottom <= a.bottom + 1 && b.height > 0;
  })).toBe(true);
}

for (const calm of [false, true]) {
  for (const width of [360, 1280]) {
    const name = `${calm ? 'Calm' : 'Standard'} ${width}`;
    test(`STORY-015 AC3 ${name}: from the report's values to the page with the row, and back to the button`, async ({ page }) => {
      requireEnv();
      const w = await seedReviewWorld(db(), { calm });
      const doc = docOf(w, 'A'); const glu = idOf(w, 'GLU');
      await page.setViewportSize({ width, height: 800 });
      await signInAs(page, 'owner');
      const asked = signs(page);
      await page.goto(`/reports/${doc}`);
      await expect(T(page, 'report-values-title')).toHaveText('Values');
      // in Standard on a laptop the paper stands beside the values, so the file is asked for when the report opens, once (STORY-133)
      const beside = !calm && width === 1280;
      if (beside) await expect(T(page, 'report-paper-open')).toBeVisible(); else expect(asked, 'reading the report opens no file').toEqual([]);
      const see = await seeButton(page, glu);
      if (!beside) await expect(see).toHaveText('See on report');
      await see.click();
      await expect(T(page, 'report-page-title')).toHaveText('Page 2 of 2');
      await expect(T(page, 'report-page-row')).not.toContainText('Row for'); await expect(T(page, 'report-page-row'), 'it names its test').toHaveText(/glucose/i);
      await rowShown(page);
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/reports/${doc}/page/2?row=${glu}`);
      expect(await page.title(), 'no test or person name in the tab title').not.toMatch(/glucose|olive/i);
      await T(page, 'report-page-bigger').click();
      await expect(T(page, 'report-page-size')).toHaveText('Size: 150%');
      await rowShown(page);
      await T(page, 'report-page-prev').click();
      await expect(T(page, 'report-page-title')).toHaveText('Page 1 of 2');
      await expect(T(page, 'report-page-region').locator('img')).toBeVisible();
      await expect(T(page, 'page-highlight')).toHaveCount(0);
      await T(page, 'report-page-back').click();
      const back = await afterBack(page, glu);
      await expect.poll(() => focused(page)).toBe(back);
      await (await seeButton(page, glu)).click();
      await rowShown(page);
      expect(asked.length, 'one opening of the file for the visit').toBe(1);
    });
  }

  test(`STORY-015 AC3 ${calm ? 'Calm' : 'Standard'}: from a chart, the page lies over the chart and Back returns to the point`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { calm });
    const id = idOf(w, 'CHOL');
    await page.setViewportSize({ width: 360, height: 800 });
    await signInAs(page, 'owner');
    await page.goto('/');
    await openTrends(page);
    await expectTabState(page, 'content');
    await openTest(page, 'CHOL_TOTAL');
    const at = page.url();
    for (const way of ['button', 'browser'] as const) {
      await openDetails(page, id);
      await T(page, `trend-see-${id}`).click();
      await expect(T(page, 'see-on-report').getByTestId('report-page-title')).toHaveText('Page 1 of 2');
      await rowShown(page);
      expect(page.url(), 'no address of its own').toBe(at);
      if (way === 'button') await T(page, 'report-page-back').click(); else await page.goBack();
      await expect(T(page, 'see-on-report')).toHaveCount(0);
      await expect(T(page, `trend-detail-${id}`)).toBeVisible();
      await expect.poll(() => focused(page)).toBe(`trend-see-${id}`);
      await T(page, 'trend-details-close').click();
    }
  });
}

test('STORY-015 AC3 a viewer sees the values and the page', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await signInAs(page, 'viewer');
  await page.goto(`/reports/${docOf(w, 'A')}`);
  await (await seeButton(page, idOf(w, 'LDL'))).click();
  await expect(T(page, 'report-page-title')).toHaveText('Page 1 of 2');
  await rowShown(page);
});
