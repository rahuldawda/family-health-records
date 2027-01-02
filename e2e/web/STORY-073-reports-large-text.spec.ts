// STORY-073 (design-manager 23 Dec 2026 section 15, items 1 and 2): the Reports list in Calm at 200% text on a narrow phone. Nothing sticks out of its card, the page does not scroll
// sideways, and words that have room on a line are not split. 200% text is the root font size, as in the other large-text specs. Synthetic reports only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { reportId, reportSql, settled } from './support/reports.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(async () => {
  requireEnv();
  const fam = await seedFamily(db(), []);
  const profile = `'${fam.owner.profileId}'`;
  const uploader = `'${fam.owner.userId}'`;
  await db().exec([
    reportSql({ key: 'large-rx', profile, uploader, type: 'prescription', date: '2026-01-05', addedAt: '2026-01-06T10:00:00Z' }),
    reportSql({ key: 'large-bill', profile, uploader, type: 'bill', date: '2025-03-02', addedAt: '2026-01-06T10:00:00Z', handwritten: true }),
    reportSql({ key: 'large-visit', profile, uploader, type: 'consultation_note', date: '2026-01-04', addedAt: '2026-01-06T10:00:00Z' }),
    reportSql({ key: 'large-undated', profile, uploader, date: null, addedAt: '2026-01-06T10:00:00Z' }),
  ].join('\n'));
  await db().exec(`delete from public.activity_log; ${chooseLookSql(fam.owner.userId, 'calm')}`);
});

/** How many lines the element's own words take. */
const lines = (page: Page, testId: string) => page.getByTestId(testId).evaluate((el) => {
  const r = document.createRange();
  r.selectNodeContents(el);
  return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
});

for (const width of [320, 360]) {
  test(`STORY-073 Reports in Calm at ${width} px and 200% text: nothing sticks out of a card, no sideways scroll, "Undated" is whole (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await signInAs(page, 'owner');
    await page.goto('/reports');
    await settled(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    await expect(page.getByTestId(`reports-row-handwritten-${reportId('large-bill')}`)).toBeVisible();
    const out = await page.locator('a.report-row').evaluateAll((cards) => cards.flatMap((card) => {
      const right = card.getBoundingClientRect().right;
      return [...card.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > right + 0.5).map((e) => `${e.className} +${Math.round(e.getBoundingClientRect().right - right)}`);
    }));
    expect(out).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await lines(page, 'reports-year-undated'), '"Undated"').toBe(1);
    expect(await lines(page, `reports-row-type-${reportId('large-rx')}`), '"Prescription"').toBe(1);
    // two words: two lines at most, so "Consultation" is not split
    expect(await lines(page, `reports-row-type-${reportId('large-visit')}`), '"Consultation note"').toBeLessThanOrEqual(2);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/reports-calm-${width}-200.png`, fullPage: true });
  });
}
