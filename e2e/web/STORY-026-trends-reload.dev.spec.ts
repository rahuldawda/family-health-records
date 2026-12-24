// STORY-026 (developer test): after a reload on a step inside Trends the tab is shown, and Back (on screen or the browser's) never leaves the person where nothing happens. A real browser's history; synthetic people only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { chartReady, expectTabState, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });
const steps = (page: Page) => page.evaluate(() => (history.state as { fhrTrends?: number; fhrSee?: boolean } | null)?.fhrTrends ?? 0);

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-026 ${look}: reload on a step inside Trends, then Back in the page and in the browser (web)`, async ({ page }) => {
    test.setTimeout(240_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    /** From the tab: (Calm) More tests, then one trend. */
    const toTrend = async () => {
      if (look === 'calm') await page.getByTestId('trends-more').click();
      await page.getByTestId('trends-row-LDL_C').click();
      await chartReady(page);
    };
    const onTab = async (at: string) => {
      await expectTabState(page, 'content');
      await expect.poll(() => steps(page), { message: `${at}: history stands on the tab's own entry` }).toBe(0);
      await expect(page.getByTestId('trend-title'), at).toHaveCount(0);
      await expect(page.getByTestId('trends-back'), at).toHaveCount(0);
    };
    const open = async () => { await page.goto('/'); await page.goto('/trends'); await expectTabState(page, 'content'); };
    const reloads: [string, () => Promise<void>][] = [
      ['on a trend', toTrend],
      ['on a trend with "See on report" open', async () => {
        await toTrend();
        await page.getByTestId('trend-list-toggle-1').click();
        await page.locator('[data-testid^="trend-row-see-"]').first().click();
        await expect.poll(() => page.evaluate(() => !!(history.state as { fhrSee?: boolean } | null)?.fhrSee)).toBe(true);
      }],
    ];
    if (look === 'calm') reloads.push(['on More tests', async () => { await page.getByTestId('trends-more').click(); await expect(page.getByTestId('trends-all-title')).toBeVisible(); }]);
    for (const [name, go] of reloads) {
      // the browser's Back: one press leaves Trends
      await open(); await go(); await page.reload(); await onTab(`reload ${name}`);
      await page.goBack();
      await expect.poll(() => new URL(page.url()).pathname, { message: `reload ${name}: the browser's Back leaves Trends at once` }).toBe('/');
      // the in-page Back: one press per level
      await open(); await go(); await page.reload(); await onTab(`reload ${name}`);
      await toTrend();
      await page.getByTestId('trend-back').click();
      if (look === 'calm') { await expect(page.getByTestId('trends-all-title'), name).toBeVisible(); await page.getByTestId('trends-back').click(); }
      await onTab(`reload ${name}, a trend opened and left`);
    }
    // Back to a step from another screen, then Forward to a step that is gone
    await open(); await toTrend();
    await page.goBack();
    if (look === 'calm') await page.goBack();
    await onTab('left a trend');
    await page.goForward();
    await onTab('forward');
    await toTrend();
    await page.getByTestId('trend-back').click();
    if (look === 'calm') await page.getByTestId('trends-back').click();
    await onTab('after forward');
  });
}
