// STORY-015 AC3 and AC7 (S5-B10): the values of a report and the page view: axe, 320 px, text at 200%, target sizes and nothing running off the side. Developer spec. Synthetic people only.
// With SHOTS=<folder> it also saves screenshots for the design check (synthetic data only).
import { least, seeButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';
import { expectTabState, openDetails, openTest, openTrends } from './support/trends.ts';

const shot = async (page: Page, name: string): Promise<void> => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
/** Nothing makes the window scroll sideways (the page picture scrolls inside its own box), and every button is tall enough: 48 px on a phone, 36 for a mouse. */
async function fits(page: Page, calm: boolean, scope: string, where: string): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `sideways scroll ${where}`).toBeLessThanOrEqual(0);
  const small = await page.locator(`${scope} button`).evaluateAll((els, min) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < min - 0.5).map((e) => e.getAttribute('data-testid') ?? e.tagName), calm ? 64 : least(page.viewportSize()!.width));
  expect(small, `targets ${where}`).toEqual([]);
  const cut = await page.locator(`${scope} button, ${scope} h1, ${scope} h2`).evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute('data-testid') ?? e.tagName));
  expect(cut, `cut words ${where}`).toEqual([]);
}
const bigText = (page: Page) => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });

for (const calm of [false, true]) {
  for (const width of [320, 360, 768, 1280]) {
    const name = `${calm ? 'Calm' : 'Standard'} ${width}`;
    test(`STORY-015 AC7 ${name}: values and page view pass axe and fit at 100% and 200% text`, async ({ page }) => {
      requireEnv();
      const w = await seedReviewWorld(db(), { calm });
      await page.setViewportSize({ width, height: width < 400 ? 640 : 800 });
      await signInAs(page, 'owner');
      for (const percent of [100, 200]) {
        const at = `${name} ${percent}%`;
        await page.goto(`/reports/${docOf(w, 'A')}`);
        await expect(T(page, 'report-values')).toBeVisible();
        if (percent === 200) await bigText(page);
        await expectNoAxeViolations(page, `report ${at}`);
        await fits(page, calm, calm ? '.report-values-section' : '[data-testid="report-values"]', `report ${at}`);
        await shot(page, `${calm ? 'calm' : 'standard'}-${width}-${percent}-values`);
        await (await seeButton(page, idOf(w, 'GLU'))).click();
        await expect(T(page, 'page-highlight')).toBeVisible();
        if (percent === 200) await bigText(page);
        await expectNoAxeViolations(page, `page view ${at}`);
        await fits(page, calm, '[data-testid="report-page"]', `page view ${at}`);
        await shot(page, `${calm ? 'calm' : 'standard'}-${width}-${percent}-page`);
        await T(page, 'report-page-bigger').click();
        await T(page, 'report-page-bigger').click();
        await fits(page, calm, '[data-testid="report-page"]', `page view bigger ${at}`);
      }
    });
  }

  test(`STORY-015 AC7 ${calm ? 'Calm' : 'Standard'} 320: the page over a chart passes axe and fits at 200% text`, async ({ page }) => {
    requireEnv();
    const w = await seedReviewWorld(db(), { calm });
    const id = idOf(w, 'CHOL');
    await page.setViewportSize({ width: 320, height: 640 });
    await signInAs(page, 'owner');
    await page.goto('/');
    await openTrends(page);
    await expectTabState(page, 'content');
    await openTest(page, 'CHOL_TOTAL');
    await openDetails(page, id);
    await bigText(page);
    await T(page, `trend-see-${id}`).click();
    await expect(T(page, 'page-highlight')).toBeVisible();
    await expectNoAxeViolations(page, 'page over a chart');
    await fits(page, calm, '[data-testid="see-on-report"]', 'page over a chart');
    await shot(page, `${calm ? 'calm' : 'standard'}-320-200-over-chart`);
  });
}
