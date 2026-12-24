// STORY-107 (design review, 23 Dec 2026): the frame on the review picture stands outside the printed row and stays on it after "Bigger" and "Smaller"; in the report
// table the status pill stays on one line. Synthetic people only.
import { expect, test } from '@playwright/test';
import { ROWS } from '../support/seed-review-data.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { docOf, idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(async () => { requireEnv(); });
/** Where the LDL row stands on the page of fixture fx01, as fractions of the page: a row about 1% high, the case where a frame drawn inwards covers the numbers. */
const FX01_LDL: [number, number, number, number] = [0.0672, 0.2817, 0.736, 0.0107];
const rows = ROWS.map((r) => (r.key === 'LDL' ? { ...r, box: FX01_LDL } : r));

for (const width of [360, 768, 1280] as const) {
  test(`STORY-107 AC8 VR-2 at ${width}: the frame covers nothing of the row, also after Bigger and Smaller (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const w = await seedReviewWorld(db(), { roles: ['member'], rows });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    const mark = page.getByTestId('page-highlight');
    await expect(mark).toBeVisible();
    // the frame as a share of the picture: the same before and after a change of size, so it stays on its row
    const read = () => mark.evaluate((e) => {
      const s = getComputedStyle(e);
      const img = e.parentElement!.querySelector('img')!.getBoundingClientRect();
      const b = e.getBoundingClientRect();
      return { border: parseFloat(s.borderTopWidth), offset: parseFloat(s.outlineOffset), outline: parseFloat(s.outlineWidth), inset: s.boxShadow.includes('inset'), x: (b.x - img.x) / img.width, y: (b.y - img.y) / img.height, w: b.width / img.width, h: b.height / img.height, imgWidth: img.width };
    });
    const first = await read();
    // design 139: below 200 percent the picture shows its left end, from 200 the row's middle is in its middle (the 1280 pane always centres); the line says when part is hidden
    const placed = () => mark.evaluate((e) => {
      const box = (e.closest('.review-crop-scroll') ?? e.closest('.review-page'))!;
      const [r, b, img] = [e.getBoundingClientRect(), box.getBoundingClientRect(), e.parentElement!.querySelector('img')!.getBoundingClientRect()];
      return { zoom: img.width / box.clientWidth, left: box.scrollLeft, off: r.x + r.width / 2 - (b.x + box.clientWidth / 2), room: img.width - box.clientWidth, out: r.left < b.left - 2 || r.right > b.left + box.clientWidth + 2, rowPx: r.height };
    });
    const stands = async (when: string) => {
      await expect.poll(async () => {
        const n = await placed();
        const centred = width >= 1280 || n.zoom > 1.9;
        // at either end of the travel the middle cannot be reached
        const ok = centred ? Math.abs(n.off) < 4 || n.left < 1 || Math.abs(n.left - n.room) < 2 : n.left < 1;
        const line = page.getByTestId('review-crop-hidden');
        const shown = await line.isVisible();
        const silent = shown || (await line.count()) === 0 || (await line.evaluate((e) => getComputedStyle(e).visibility)) === 'hidden';
        return ok && shown === n.out && silent;
      }, { message: when }).toBe(true);
    };
    await stands('on opening');
    const opening = await placed();
    expect(opening.rowPx >= 16 || opening.zoom > 2.9, `row ${opening.rowPx} px at ${opening.zoom}`).toBe(true);
    expect([first.border, first.offset >= 0, first.outline, first.inset]).toEqual([0, true, 4, false]);
    // from 1280 the whole page is shown: the box inside the frame holds the whole printed row (on a phone the picture is a cut-out, placed by the same rule)
    if (width >= 1280) {
      const [x, y, rw, rh] = FX01_LDL;
      expect([first.x <= x, first.y <= y, first.x + first.w >= x + rw, first.y + first.h >= y + rh]).toEqual([true, true, true, true]);
    }
    for (const id of ['review-crop-bigger', 'review-crop-smaller']) {
      await page.getByTestId(id).click({ force: true });
      await stands(`after ${id}`);
      const now = await read();
      for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(now[k] - first[k]), `${k} after ${id}`).toBeLessThan(0.01);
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
