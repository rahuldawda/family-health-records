// STORY-101 AC9 (web, developer spec): the buttons of the withdraw dialog stay at the bottom edge while its text scrolls. "Try again" is in the text: reached by keyboard it is never behind them
// (WCAG 2.2, 2.4.11), and at the end of the text it stands clear of them. A line over the buttons says that text is hidden below, and only then. Needs local Supabase.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { pageAnswered } from './support/viewport.ts';

async function openDialog(page: Page, look: { width: number; height: number; text: string; mode: 'calm' | 'standard' }, datesFail: boolean): Promise<void> {
  requireEnv();
  const fam = await seedFamily(db(), ['caregiver']);
  const nani = await addManagedAdult(db(), fam, { name: 'Nani Withdraw', dob: OLD_DOB, by: 'caregiver' });
  await db().exec(chooseLookSql(fam.owner.userId, look.mode));
  if (datesFail) await page.route('**/functions/v1/withdraw-consent-preview', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.continue()));
  await page.setViewportSize({ width: look.width, height: look.height });
  await signInAs(page, 'owner');
  await page.goto(`/family/person/${nani}`);
  await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, look.text); await pageAnswered(page); // by the CSSOM: the content policy refuses a style element
  await page.getByTestId('person-withdraw').click();
  await expect(page.getByTestId(datesFail ? 'withdraw-retry' : 'withdraw-confirm')).toBeVisible();
}

/** How far the focused button is from the edges of what can be seen of the text: the top of the dialog and the top of the buttons' bar. Negative: it is cut or covered. */
const room = (page: Page) => page.evaluate(() => {
  const button = document.activeElement!.getBoundingClientRect();
  const dialog = document.querySelector('dialog')!.getBoundingClientRect();
  const bar = document.querySelector('.dialog-actions')!.getBoundingClientRect();
  return Math.floor(Math.min(button.top - Math.max(0, dialog.top), bar.top - button.bottom) + 0.5);
});

for (const look of [
  { width: 360, height: 520, text: '100%', mode: 'standard' },
  { width: 360, height: 640, text: '130%', mode: 'standard' },
  { width: 320, height: 480, text: '200%', mode: 'calm' },
  { width: 1280, height: 720, text: '100%', mode: 'standard' },
] as const) {
  test(`STORY-101 AC9 "Try again" reached by keyboard is not behind the buttons (${look.width}x${look.height}, ${look.text}, ${look.mode})`, async ({ page }) => {
    await openDialog(page, look, true);
    await expect(page.getByTestId('withdraw-cancel')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByTestId('withdraw-retry')).toBeFocused();
    // polled: WebKit scrolls to a focused element from a timer. 5 px: the focus ring.
    await expect.poll(() => room(page)).toBeGreaterThanOrEqual(5);
    await page.evaluate(() => { const d = document.querySelector('dialog')!; d.scrollTop = d.scrollHeight; });
    expect(await room(page), 'at the end of the text').toBeGreaterThanOrEqual(5);
  });
}

test('STORY-101 AC9 a line over the buttons says that text is hidden below, and goes at the end of the text', async ({ page }) => {
  await openDialog(page, { width: 320, height: 480, text: '100%', mode: 'standard' }, false);
  await expect(page.getByRole('dialog').getByText(/deleted by/)).toBeAttached();
  const line = () => page.evaluate(() => getComputedStyle(document.querySelector('.dialog-actions')!).boxShadow !== 'none');
  await expect.poll(line).toBe(true);
  await page.evaluate(() => { const d = document.querySelector('dialog')!; d.scrollTop = d.scrollHeight; });
  await expect.poll(line).toBe(false);
});
