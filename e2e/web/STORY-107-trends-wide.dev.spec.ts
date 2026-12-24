// STORY-107 AC7 (design review, 23 Dec 2026): on a tablet and a desktop window the Trends rows stay one column, so the range line runs across the row and
// no pill is squeezed. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { expectTabState, openTrends, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });

for (const look of ['standard', 'calm'] as const) for (const width of [768, 1280] as const) {
  test(`STORY-107 AC7 TR-1 ${look} at ${width}: the line runs across the row and nothing is squeezed (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    await openTrends(page);
    await expectTabState(page, 'content');
    if (look === 'calm') await page.getByTestId('trends-more').click();
    await expect(page.getByTestId('trends-row-rangeline-LDL_C')).toBeVisible();
    const rows = await page.locator('.trends-row').evaluateAll((els) => els.map((row) => {
      const s = getComputedStyle(row);
      const inner = row.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      const line = row.querySelector('.range-line');
      const box = row.getBoundingClientRect();
      const pills = [...row.querySelectorAll('.range-status, .range-chip')].map((p) => p.getBoundingClientRect());
      return {
        id: row.getAttribute('data-testid'),
        lineShort: line ? inner - line.getBoundingClientRect().width : 0,
        outside: pills.filter((p) => p.right > box.right + 0.5).length,
        tall: pills.filter((p) => p.height > p.width).length,
      };
    }));
    expect(rows.length).toBeGreaterThan(1);
    for (const r of rows) expect([r.lineShort <= 1, r.outside, r.tall], r.id!).toEqual([true, 0, 0]);
  });
}
