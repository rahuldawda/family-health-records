// STORY-058 "Whose reports?" (web, developer spec): the browser's scroll to a focused row may come after the sheet's own (WebKit scrolls from a timer). The row stays clear of the
// head in either order. The late scroll is made on purpose here, and the first row is made taller than the room under the head, as a wider font can make it. Needs local Supabase.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { openSheet } from './support/person.ts';
import { pageAnswered } from './support/viewport.ts';

test('STORY-058 at 320 px and 200% text a late scroll of the browser does not put a tall row back under the head (web)', async ({ page }) => {
  requireEnv();
  const fam = await seedFamily(db(), ['caregiver']);
  await addManagedAdult(db(), fam, { name: 'Test Person 01', dob: OLD_DOB, relationship: 'grandparent' });
  await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
  await page.setViewportSize({ width: 320, height: 568 });
  await signInAs(page, 'owner');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  await openSheet(page);
  const rows = page.locator('[data-testid^="whose-row-"]');
  // set through the CSSOM: the content security policy allows no style element
  await rows.first().evaluate((row) => { row.style.minHeight = '465px'; });
  await rows.last().focus();
  await page.evaluate(() => {
    const w = window as unknown as { __scrolls: number };
    w.__scrolls = 0;
    // after the key is up, as a timer does on a busy computer
    document.addEventListener('keyup', () => setTimeout(() => { document.activeElement!.scrollIntoView({ block: 'nearest' }); w.__scrolls++; }, 0), true);
  });
  const presses = (await rows.count()) - 1;
  for (let i = 1; i <= presses; i++) {
    await page.keyboard.press('Shift+Tab');
    await page.waitForFunction((n) => (window as unknown as { __scrolls: number }).__scrolls >= n, i);
  }
  await expect(rows.first()).toBeFocused();
  expect(await page.evaluate(() => Math.round(document.activeElement!.getBoundingClientRect().top - document.querySelector('.whose-head')!.getBoundingClientRect().bottom))).toBeGreaterThanOrEqual(0);
});
