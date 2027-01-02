// STORY-106 AC7, AC8, AC9 (web): the selected tab and the pills as the browser draws them. Synthetic people only.
// Not here: one screen with all six pills needs Home value rows (STORY-028); each pill is covered in the STORY-106 component files.
import { expect, test } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { SETS, colourVar, useSet } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';
import { expectTabState, openTrends, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-106 AC7 AC8 AC9 ${look}: the selected tab has its own weight (and in Calm its pill), and Trends passes axe in each set (web)`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 360, height: 740 });
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    for (const s of SETS) {
      await useSet(page, s);
      await openTrends(page);
      await expectTabState(page, 'content');
      const tabs = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('nav a, nav button')].map((e) => {
        const painted = [e, ...e.querySelectorAll('*')].filter((x) => getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(getComputedStyle(x).borderTopLeftRadius) >= 16);
        return { on: e.getAttribute('aria-current') === 'page', weight: getComputedStyle(e).fontWeight, pill: painted.map((x) => getComputedStyle(x).backgroundColor) };
      }));
      const on = tabs.filter((t) => t.on);
      expect(on, 'one selected tab').toHaveLength(1);
      expect(on[0]!.weight).toBe(look === 'calm' ? '700' : '500');
      if (look === 'calm') expect(on[0]!.pill).toContain(await colourVar(page, '--color-chip')); else expect(on[0]!.pill).toEqual([]); // STORY-133
      for (const t of tabs.filter((x) => !x.on)) expect([t.weight, t.pill]).toEqual(['400', []]);
      await expectNoAxeViolations(page, `trends ${look} ${s.palette} ${s.mode}`);
    }
  });
}
