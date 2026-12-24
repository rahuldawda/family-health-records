// STORY-107 (design review, 23 Dec 2026): the frame on the review picture stands outside the printed row and stays on it after "Bigger" and "Smaller"; in the report
// table the status pill stays on one line. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { docOf, idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(async () => { requireEnv(); });

for (const width of [360, 768, 1280] as const) {
  test(`STORY-107 AC8 VR-2 at ${width}: the frame covers nothing of the row, also after Bigger and Smaller (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedReviewWorld(db(), { roles: ['member'] });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    const mark = page.getByTestId('page-highlight');
    await expect(mark).toBeVisible();
    // the frame as a share of the picture: the same before and after a change of size, so it stays on its row
    const read = () => mark.evaluate((e) => {
      const s = getComputedStyle(e);
      const img = e.parentElement!.querySelector('img')!.getBoundingClientRect();
      const b = e.getBoundingClientRect();
      return { border: parseFloat(s.borderTopWidth), offset: parseFloat(s.outlineOffset), outline: parseFloat(s.outlineWidth), inset: s.boxShadow.includes('inset'), x: (b.x - img.x) / img.width, y: (b.y - img.y) / img.height, w: b.width / img.width, imgWidth: img.width };
    });
    const first = await read();
    expect([first.border, first.offset >= 0, first.outline, first.inset]).toEqual([0, true, 4, false]);
    for (const id of ['review-crop-bigger', 'review-crop-smaller']) {
      await page.getByTestId(id).click();
      const now = await read();
      for (const k of ['x', 'y', 'w'] as const) expect(Math.abs(now[k] - first[k]), `${k} after ${id}`).toBeLessThan(0.01);
    }
  });
}

for (const width of [960, 1024, 1280, 1440] as const) {
  test(`STORY-107 DF-3 report table at ${width}: each status pill is one line and nothing scrolls sideways (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedReviewWorld(db(), { roles: ['member'] });
    await signInAs(page, 'owner');
    await page.goto(`/reports/${docOf(w, 'A')}`);
    const pills = page.locator('.report-value-table .range-status');
    await expect(pills.first()).toBeVisible();
    const tall = await pills.evaluateAll((els) => els.filter((p) => p.getBoundingClientRect().height > 1.8 * parseFloat(getComputedStyle(p).lineHeight)).length);
    expect(tall).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
