// STORY-014 (web forms): a focused field keeps its size, so nothing below moves; the focus mark stays 2 px (the border's 1 px and 1 px inside it). Large text, where the field is as high as its words. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld } from './support/review.ts';

test.beforeEach(() => { requireEnv(); });

// `below` is measured from the dialog's heading, not from the window. The dialog scrolls inside itself, and after a failed save focus() scrolls it to show the field. CI's WebKit did that
// only after the focused measurement (the hint 51 px apart, run 51743661963), which is a scroll, not a movement. Both rects are read in one task, so a scroll cannot come between them.
const look = (page: Page) => page.evaluate(() => {
  const field = document.querySelector('[data-testid="review-change-value"]')!;
  const s = getComputedStyle(field);
  const d = document.querySelector('[data-testid="review-change"]')!;
  const top = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? null;
  const at = { winY: window.scrollY, docH: document.documentElement.scrollHeight, dlgScroll: d.scrollTop, dlgH: d.scrollHeight, dlg: top('review-change'), title: top('review-change-title'), test: top('review-change-test'), label: document.querySelector('label[for="review-change-value"]')!.getBoundingClientRect().top, field: top('review-change-value'), hint: top('review-change-hint'), err: top('review-change-value-error'), active: (document.activeElement as HTMLElement | null)?.dataset.testid ?? document.activeElement?.tagName };
  return { at, height: field.getBoundingClientRect().height, below: document.querySelector('[data-testid="review-change-hint"]')!.getBoundingClientRect().top - document.querySelector('[data-testid="review-change-title"]')!.getBoundingClientRect().top, border: s.borderTopWidth, shadow: s.boxShadow, colour: s.borderTopColor };
});

for (const calm of [false, true]) {
  test(`STORY-014 ${calm ? 'calm' : 'standard'}: focusing a field moves nothing, and a wrong one keeps its error colour in the whole mark (web)`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await seedReviewWorld(db(), { calm });
    await signInAs(page, 'owner');
    await openValue(page, idOf(w, 'LDL'));
    await expect(T(page, 'review-no')).not.toHaveAttribute('aria-disabled', 'true');
    await T(page, 'review-no').click();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); // by the CSSOM: the content policy refuses a style tag
    const field = T(page, 'review-change-value');
    for (const wrong of [false, true]) {
      if (wrong) { await field.fill(''); await T(page, 'review-change-save').click(); await expect(field).toHaveAttribute('aria-invalid', 'true'); }
      await field.focus();
      const focused = await look(page);
      await field.blur();
      const rest = await look(page);
      await page.waitForTimeout(500);
      const later = await look(page);
      console.log(`PROBE ${calm ? 'calm' : 'standard'} wrong=${wrong} rep=${test.info().repeatEachIndex} belowDiff=${focused.below - rest.below} winDiff=${focused.at.hint! - rest.at.hint!} focused=${JSON.stringify(Object.values(focused.at))} rest=${JSON.stringify(Object.values(rest.at))} later=${JSON.stringify(Object.values(later.at))}`);
      expect(focused.height, 'the field is as high focused as not').toBe(rest.height);
      expect(focused.below, 'what stands below does not move').toBe(rest.below);
      expect(focused.border).toBe('1px');
      expect(focused.shadow, 'the second pixel of the mark, in the border\'s colour').toContain(`${focused.colour} 0px 0px 0px 1px inset`);
      if (!wrong) expect(focused.colour).not.toBe(rest.colour); else expect(focused.colour).toBe(rest.colour);
    }
  });
}
