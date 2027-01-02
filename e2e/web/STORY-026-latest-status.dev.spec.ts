// STORY-026 and STORY-107 (design section 142): on TR-2 the status pill stands beside the latest value and wraps below it when there is no room; "Back" keeps off the title. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { expectTabState, openTest, seedTrendsWorld } from './support/trends.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); });
const SIZES = [{ width: 320, text: 100 }, { width: 320, text: 200 }, { width: 360, text: 100 }, { width: 360, text: 200 }, { width: 1280, text: 100 }, { width: 1280, text: 200 }] as const;

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-026 STORY-107 ${look}: the latest value's status is on screen at 320 to 1280 and at 200% text (web)`, async ({ page }) => {
    test.setTimeout(180_000);
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    for (const s of SIZES) {
      const at = `${look} ${s.width} ${s.text}%`;
      await page.setViewportSize({ width: s.width, height: 800 });
      await page.goto('/trends');
      await expectTabState(page, 'content');
      if (look === 'calm') await page.getByTestId('trends-more').click();
      await openTest(page, 'LDL_C');
      // CSSOM, not a style tag: the app's CSP blocks injected style elements
      await page.evaluate((t) => { document.documentElement.style.fontSize = t === 100 ? '' : `${t}%`; }, s.text); await pageAnswered(page);
      const pill = page.getByTestId('trend-latest-status');
      await expect(pill, at).toBeVisible();
      const [p, v, back, title] = await Promise.all(['trend-latest-status', 'trend-latest', 'trend-back', 'trend-title'].map(async (id) => (await page.getByTestId(id).boundingBox())!));
      expect(p!.x, at).toBeGreaterThanOrEqual(0);
      expect(p!.x + p!.width, at).toBeLessThanOrEqual(s.width + 0.5);
      expect(p!.y + p!.height, at).toBeLessThanOrEqual(v!.y + v!.height + 0.5);
      if (look === 'calm') expect(title!.y - (back!.y + back!.height), `${at}: space under Back`).toBeGreaterThanOrEqual(11.5);
      else expect(Math.max(title!.x - (back!.x + back!.width), title!.y - (back!.y + back!.height)), `${at}: the arrow stands before the title, or over it where there is no room, and keeps off it (STORY-133)`).toBeGreaterThanOrEqual(-0.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), at).toBeLessThanOrEqual(1);
      if (process.env.SHOTS) {
        await pill.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `${process.env.SHOTS}/tr2-${look}-${s.width}-${s.text}.png` });
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    }
  });
}
