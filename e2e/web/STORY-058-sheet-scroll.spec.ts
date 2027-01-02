// STORY-058 "Whose reports?" (web, developer spec): the sheet's own scrolling never moves the list after the person has moved on, and a row reached by keyboard is clear of
// the head without help from the next frame or from ":focus-visible". Frames are held back on purpose, as a busy computer does. Synthetic people only. Needs local Supabase.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openSheet } from './support/person.ts';
import { pageAnswered } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  for (let i = 1; i <= 11; i++) await addManagedAdult(db(), fam, { name: `Test Person ${String(i).padStart(2, '0')}`, dob: OLD_DOB, relationship: 'grandparent' });
  await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
});

type Held = { __hold: boolean; __release: () => void };
/** Frames can be held back and let go later. */
async function holdableFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    const queue: FrameRequestCallback[] = [];
    const w = window as unknown as Held;
    w.__hold = false;
    w.__release = () => { w.__hold = false; queue.splice(0).forEach((f) => f(performance.now())); };
    window.requestAnimationFrame = (f) => (w.__hold ? (queue.push(f), 0) : real(f));
  });
}
const hold = (page: Page) => page.evaluate(() => { (window as unknown as Held).__hold = true; });
const release = (page: Page) => page.evaluate(() => { (window as unknown as Held).__release(); });
const gap = (page: Page) => page.evaluate(() => Math.round(document.activeElement!.getBoundingClientRect().top - document.querySelector('.whose-head')!.getBoundingClientRect().bottom));
const lastRow = (page: Page) => page.locator('[data-testid^="whose-row-"]').last();

test('STORY-058 a frame that comes late does not throw the list back to the top after the person has scrolled (web)', async ({ page }) => {
  await holdableFrames(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await signInAs(page, 'owner');
  // the button was last reached by keyboard, so the focus the sheet gives its first row counts as keyboard focus
  await openSheet(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  await hold(page);
  await openSheet(page);
  const sheet = page.getByTestId('whose-sheet');
  await sheet.evaluate((d) => { d.scrollTop = d.scrollHeight; });
  const end = await sheet.evaluate((d) => d.scrollTop);
  expect(end).toBeGreaterThan(0);
  await release(page);
  expect(await sheet.evaluate((d) => d.scrollTop)).toBe(end);
});

for (const answer of ['as the browser says', 'no, for programmatic focus (as assumed of WebKit)'] as const) {
  test(`STORY-058 at 320 px and 200% text a row reached with the arrows is clear of the head at once; ":focus-visible": ${answer} (web)`, async ({ page }) => {
    await holdableFrames(page);
    if (answer !== 'as the browser says') {
      await page.addInitScript(() => {
        const real = Element.prototype.matches;
        Element.prototype.matches = function (this: Element, s: string) { return s.includes(':focus-visible') ? false : real.call(this, s); } as typeof real;
      });
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await signInAs(page, 'owner');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    await openSheet(page);
    await lastRow(page).focus();
    await hold(page);
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('ArrowUp');
      expect(await gap(page), `${i + 1} up from the last person, no frame yet`).toBeGreaterThanOrEqual(0);
    }
    for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowDown');
    await expect(lastRow(page)).toBeFocused();
    await expect(lastRow(page)).toBeInViewport({ ratio: 0.99 });
  });
}

test('STORY-058 at 320 px and 200% text a row reached with Shift+Tab is clear of the head (web)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await signInAs(page, 'owner');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  await openSheet(page);
  await lastRow(page).focus();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await gap(page), `${i + 1} back from the last person`).toBeGreaterThanOrEqual(0);
  }
});
