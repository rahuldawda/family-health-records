// STORY-058 "Whose reports?" (web): with a large family the popover must end inside the window, so that every person can be reached, and "Close" stays on one line.
// Synthetic people only. Needs local Supabase and the stand-in. 200% browser zoom is the same as half the CSS viewport, so it is run as that.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openSheet } from './support/person.ts';
import { pageAnswered, resize } from './support/viewport.ts';

const SIZES = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '768x600', width: 768, height: 600 },
  { name: '1920x1080 at 200% zoom', width: 960, height: 540 },
  { name: '1280x720 at 200% zoom', width: 640, height: 360 },
] as const;

let fam: Family;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  for (let i = 1; i <= 11; i++) await addManagedAdult(db(), fam, { name: `Test Person ${String(i).padStart(2, '0')}`, dob: OLD_DOB, relationship: 'grandparent' });
});

const lastRow = (page: Page) => page.locator('[data-testid^="whose-row-"]').last();

/** How far things stick out below the window, and whether the last person can be hit, after the sheet is scrolled to its end. */
async function atTheEnd(page: Page) {
  await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = d.scrollHeight; });
  return lastRow(page).evaluate((row) => {
    const box = row.getBoundingClientRect();
    const sheet = row.closest('dialog')!.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { sheetBelow: Math.max(0, Math.round(sheet.bottom - window.innerHeight)), rowBelow: Math.max(0, Math.round(box.bottom - window.innerHeight)), rowHit: hit !== null && row.contains(hit) };
  });
}

for (const look of ['standard', 'calm'] as const) {
  test(`STORY-058 with 15 people the last one can be seen, focused and picked in the sheet, ${look} (web)`, async ({ page }) => {
    await db().exec(chooseLookSql(fam.owner.userId, look));
    await page.setViewportSize(SIZES[0]);
    await signInAs(page, 'owner');
    for (const size of SIZES) {
      await resize(page, size);
      await openSheet(page);
      await expect(page.locator('[data-testid^="whose-row-"]')).toHaveCount(15);
      expect.soft(await atTheEnd(page), `${size.name}, scrolled to the end`).toEqual({ sheetBelow: 0, rowBelow: 0, rowHit: true });
      // by keyboard: the arrows walk to the last person, who is then on screen
      await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = 0; });
      await page.locator('[data-testid^="whose-row-"]').first().focus();
      for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowDown');
      await expect(lastRow(page)).toBeFocused();
      await expect.soft(lastRow(page), `${size.name}, focused by keyboard`).toBeInViewport({ ratio: 0.99 });
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
    }
    // keys that arrive faster than the screen is drawn (a held arrow key on a busy computer): 13 in one frame, after one real key so that the focus counts as keyboard focus
    await openSheet(page);
    await page.locator('[data-testid^="whose-row-"]').first().focus();
    await page.keyboard.press('ArrowDown');
    await page.evaluate(() => new Promise<void>((done) => {
      for (let i = 0; i < 13; i++) document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    }));
    await expect(lastRow(page)).toBeFocused();
    await expect.soft(lastRow(page), '13 keys in one frame').toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
    // the window gets shorter while the sheet is open
    await resize(page, SIZES[0]);
    await openSheet(page);
    await resize(page, { width: 1280, height: 500 });
    expect.soft(await atTheEnd(page), 'window made shorter while open').toEqual({ sheetBelow: 0, rowBelow: 0, rowHit: true });
  });

  test(`STORY-058 "Close" in the sheet stays on one line at 320 px, ${look} (web)`, async ({ page }) => {
    await db().exec(chooseLookSql(fam.owner.userId, look));
    await page.setViewportSize({ width: 320, height: 568 });
    await signInAs(page, 'owner');
    await openSheet(page);
    const m = await page.getByTestId('whose-close').evaluate((b) => {
      const r = document.createRange();
      r.selectNodeContents(b);
      const box = b.getBoundingClientRect();
      return { lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, inside: box.left >= 0 && box.right <= window.innerWidth };
    });
    expect(m).toEqual({ lines: 1, inside: true });
  });

  for (const text of [100, 200] as const) {
    test(`STORY-058 at 320 px and ${text}% text the title and "Close" stay in view while the sheet scrolls, and no focused person is under them, ${look} (web)`, async ({ page }) => {
      await db().exec(chooseLookSql(fam.owner.userId, look));
      await page.setViewportSize({ width: 320, height: 568 });
      await signInAs(page, 'owner');
      await page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, text); await pageAnswered(page);
      await openSheet(page);
      await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = d.scrollHeight; });
      await expect(page.getByTestId('whose-title')).toBeInViewport({ ratio: 0.99 });
      await expect(page.getByTestId('whose-close')).toBeInViewport({ ratio: 0.99 });
      // nothing of the list shows above the head
      expect(await page.locator('.whose-head').evaluate((h) => Math.round(h.getBoundingClientRect().top))).toBeLessThanOrEqual(0);
      await lastRow(page).focus();
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('ArrowUp');
        await expect.poll(() => page.evaluate(() => Math.round(document.activeElement!.getBoundingClientRect().top - document.querySelector('.whose-head')!.getBoundingClientRect().bottom)), { message: `${i + 1} up from the last person` }).toBeGreaterThanOrEqual(0);
      }
      if (process.env.SHOTS_DIR) {
        await page.screenshot({ path: `${process.env.SHOTS_DIR}/${look}-320-${text}-top.png` });
        await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = d.scrollHeight / 2; });
        await page.screenshot({ path: `${process.env.SHOTS_DIR}/${look}-320-${text}-scrolled.png` });
      }
      await page.getByTestId('whose-close').click();
      await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
    });
  }

  test(`STORY-058 a thin line shows under the head that stays, only while the list is scrolled, ${look} (web)`, async ({ page }) => {
    await db().exec(chooseLookSql(fam.owner.userId, look));
    await page.setViewportSize({ width: 320, height: 568 });
    await signInAs(page, 'owner');
    await openSheet(page);
    const line = () => page.locator('.whose-head').evaluate((h) => getComputedStyle(h).boxShadow);
    expect(await line()).toBe('none');
    await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = d.scrollHeight; });
    await expect.poll(line).toContain('0px 1px 0px 0px');
    await page.getByTestId('whose-sheet').evaluate((d) => { d.scrollTop = 0; });
    await expect.poll(line).toBe('none');
  });
}
