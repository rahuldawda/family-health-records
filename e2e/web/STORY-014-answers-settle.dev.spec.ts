// STORY-014 (design section 157): "Yes", "No" and "More" become usable only 700 ms after the value came on screen and after the last move of the picture, its buttons or the hidden-row line,
// so that a second press of a double press cannot answer the next value unseen. Made-up values.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, queueOrder, seedReviewWorld, text, watch } from './support/review.ts';
import { ROWS } from '../support/seed-review-data.ts';

test.beforeEach(() => { requireEnv(); });

for (const look of ['standard', 'calm'] as const) for (const [width, tall] of [[1280, 900], [768, 1024]] as const) for (const gap of [150, 300, 500]) {
  test(`STORY-014 ${look} ${width}: two presses on "Yes" ${gap} ms apart leave the second value unanswered (web)`, async ({ page }) => {
    // in Calm at 1280 x 900 "Yes" is below the fold, and a scrolled page does not show the fault (the next value opens at the top): a taller window there
    const height = look === 'calm' && width === 1280 ? 1100 : tall;
    await page.setViewportSize({ width, height });
    const w = await seedReviewWorld(db(), { calm: look === 'calm' });
    const seen = await watch(page);
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, queueOrder()[0]!.key));
    const yes = T(page, 'review-yes');
    await expect(yes).not.toHaveAttribute('aria-disabled', 'true');
    const before = await text(T(page, 'review-check-progress'));
    const box = (await yes.boundingBox())!;
    expect(box.y + box.height, '"Yes" is in view without scrolling').toBeLessThanOrEqual(height);
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(gap); // the thing tested: the time between the two presses
    await page.mouse.click(at.x, at.y);
    await expect(T(page, 'review-check-progress')).not.toHaveText(before);
    const second = await text(T(page, 'review-check-progress'));
    await page.waitForTimeout(1500); // a press kept for later would act by now
    await expect(T(page, 'review-check-progress')).toHaveText(second);
    await T(page, 'review-check-back').click(); // sends what is held
    await expect.poll(() => seen.patches().length).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(seen.patches(), 'one answer was sent').toHaveLength(1);
  });
}

/** A thin row across the whole page: part of it is outside the picture on a phone, so the hidden-row line comes. */
const rows = ROWS.map((r) => (r.key === 'LDL' || r.key === 'HDL' ? { ...r, box: [0.02, r.key === 'LDL' ? 0.2 : 0.3, 0.96, 0.012] as typeof r.box } : r));
interface Seen { appeared: number; moved: number; on: number; place: string }
/** In the page, at every frame: for each value (by its progress line) when it came, when the picture, its buttons, the line or "Yes" last changed place, and when "Yes" first became usable. */
const sample = `
  const seen = window.__seen = {};
  const q = (id) => document.querySelector('[data-testid="' + id + '"]');
  const tick = () => {
    const yes = q('review-yes'); const progress = q('review-check-progress');
    if (yes && progress) {
      const now = performance.now();
      const place = ['review-crop', 'review-crop-bigger', 'review-crop-hidden', 'review-yes'].map((id) => { const e = q(id); if (!e) return '-'; const r = e.getBoundingClientRect(); return Math.round(r.top + scrollY) + ':' + Math.round(r.height); }).join(' ');
      const s = seen[progress.textContent] ||= { appeared: now, moved: now, on: 0, place };
      if (s.place !== place) { s.place = place; s.moved = now; }
      if (!s.on && !yes.hasAttribute('aria-disabled')) s.on = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);`;

for (const [width, height] of [[360, 740], [768, 1024], [1280, 900]] as const) {
  test(`STORY-014 ${width}: the answers stay off for 700 ms after the last move, on the first and the second value (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const w = await seedReviewWorld(db(), { rows });
    await page.addInitScript(sample);
    await signInAs(page, 'owner');
    await page.route('**/functions/v1/sign-download', async (r) => { await new Promise((done) => setTimeout(done, 1200)); await r.continue(); });
    await openValue(page, idOf(w, queueOrder(rows)[0]!.key));
    const yes = T(page, 'review-yes');
    await expect(yes).not.toHaveAttribute('aria-disabled', 'true');
    const before = await text(T(page, 'review-check-progress'));
    await yes.click();
    await expect(T(page, 'review-check-progress')).not.toHaveText(before);
    await expect(yes).not.toHaveAttribute('aria-disabled', 'true');
    const seen = Object.values(await page.evaluate(() => (window as unknown as { __seen: Record<string, Seen> }).__seen));
    expect(seen).toHaveLength(2);
    for (const [i, s] of seen.entries()) {
      // 40 ms: the page is sampled once a frame
      expect.soft(s.on - s.moved, `value ${i + 1}: usable this long after the last move`).toBeGreaterThanOrEqual(660);
      expect.soft(s.on - s.appeared, `value ${i + 1}: usable this long after it came`).toBeGreaterThanOrEqual(660);
    }
  });
}
