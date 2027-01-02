// STORY-073 (NAVIGATION section 4, design-manager 23 Dec 2026): the Standard bottom bar never splits or cuts a tab word (one row, two rows of two at large text) and hides nothing behind it. Synthetic people only.
import { LAPTOP, least } from './support/new-look.ts';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { pageAnswered, resize } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); await seedFamily(db(), ['member']); });

const SIZES = [100, 130, 200] as const;
const WIDTHS = [320, 360, 768, 1280] as const;

test('STORY-073 the tab words are whole and nothing hides behind the bar, at 320, 360, 768 and 1280 px and 100, 130 and 200 percent text', async ({ page }) => {
  await signInAs(page, 'owner');
  await expect(page.getByTestId('disclaimer-footer')).toBeVisible(); // Home ends with the footer: the last thing that could hide behind the bar
  await expect(page.getByTestId('whose-button')).toBeVisible(); // The person button comes from its own read of the family and pushes the page down when it arrives
  await expect(page.getByTestId('add-report')).toBeVisible(); // Drawn only once the role is known, and it makes the page longer: measured before that, the page is no longer scrolled to its end
  // the summary and "Add a report" arrive with later reads and make the page longer: wait for them before scrolling to its end
  await expect(page.getByTestId('summary-loading')).toHaveCount(0);
  await expect(page.getByTestId('add-report')).toBeVisible();
  for (const width of WIDTHS) {
    for (const size of SIZES) {
      const at = `${width} px at ${size} percent`;
      await resize(page, { width, height: 700 });
      await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; window.scrollTo(0, document.documentElement.scrollHeight); }, size); await pageAnswered(page);
      await expect(page.getByTestId('nav-activity')).toHaveCount(width < LAPTOP ? 0 : 1); // the bar has become the sidebar
      const items = await page.locator('.appnav-item').evaluateAll((els) => els.map((el) => {
        const range = document.createRange(); range.selectNodeContents(el.lastElementChild!); // the word, under the icon
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        const b = el.getBoundingClientRect();
        return { word: el.textContent, lines, cut: el.scrollWidth > el.clientWidth + 1, height: b.height, top: Math.round(b.top) };
      }));
      expect(items.map((i) => i.word), at).toEqual(width < LAPTOP ? ['Home', 'Reports', 'Add', 'Trends', 'Family'] : ['Home', 'Reports', 'Trends', 'Family', 'Activity']); // STORY-133: the bar of a phone, the sidebar
      for (const i of items) {
        expect.soft(i.lines, `${i.word} on one line at ${at}`).toBe(1);
        expect.soft(i.cut, `${i.word} not cut at ${at}`).toBe(false);
        expect.soft(i.height, `${i.word} height at ${at}`).toBeGreaterThanOrEqual(least(width, 56));
      }
      if (width < 768) {
        expect.soft(new Set(items.map((i) => i.top)).size, `rows at ${at}`).toBe(1); // the words stop growing at 17 px, so the five stand in one row at every text size
        const [footer, nav] = await Promise.all([page.getByTestId('disclaimer-footer').boundingBox(), page.locator('.appnav').boundingBox()]);
        expect.soft(Math.round(footer!.y + footer!.height), `the end of the page is above the bar at ${at}`).toBeLessThanOrEqual(Math.round(nav!.y) + 1);
      }
    }
  }
});
