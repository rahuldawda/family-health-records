// STORY-107 AC7 (design review, 23 Dec 2026): on a tablet and a desktop window the Trends rows stay one column, so no pill is squeezed.
// STORY-130: the list has no range line. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { expectTabState, openTrends, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); });

for (const look of ['standard', 'calm'] as const) for (const width of [768, 1280] as const) {
  test(`STORY-107 AC7 TR-1 ${look} at ${width}: nothing is squeezed (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedTrendsWorld(db());
    await db().exec(chooseLookSql(w.mainUserId, look));
    await signInAs(page, 'owner');
    await openTrends(page);
    await expectTabState(page, 'content');
    if (look === 'calm') await page.getByTestId('trends-more').click();
    await expect(page.getByTestId('trends-row-status-LDL_C')).toBeVisible(); // Standard has a grid of tests, each with its sign and word (STORY-133)
    const rows = await page.locator('.trends-row, .look-cell').evaluateAll((els) => els.map((row) => {
      const box = row.getBoundingClientRect();
      const pills = [...row.querySelectorAll('.range-status, .range-chip, .look-cell__state')].map((p) => p.getBoundingClientRect());
      return {
        id: row.getAttribute('data-testid'),
        lines: row.querySelectorAll('.range-line').length,
        outside: pills.filter((p) => p.right > box.right + 0.5).length,
        tall: pills.filter((p) => p.height > p.width).length,
      };
    }));
    expect(rows.length).toBeGreaterThan(1);
    for (const r of rows) expect([r.lines, r.outside, r.tall], r.id!).toEqual([0, 0, 0]);
  });
}
