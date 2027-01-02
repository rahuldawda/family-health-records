// STORY-120 AC2, STORY-128, STORY-133: Standard Home has no "Settings". On a phone it stands behind the name on Home; from 768 px it is the account at the end of the sidebar, then Settings.
// Calm keeps "Settings" in its top bar and does not use these.
import { expect, type Page } from '@playwright/test';
import { tabTo } from './family.ts';

/** The two steps to Settings at this width; waits until the navigation is there. On a phone it goes to Home first. */
async function steps(page: Page): Promise<[string, string]> {
  await expect(page.getByTestId('nav-home')).toBeVisible();
  if (await page.getByTestId('account-open').isVisible()) return ['account-open', 'account-settings'];
  if (!(await page.getByTestId('home-title').count())) await page.getByTestId('nav-home').click();
  await expect(page.getByTestId('whose-button')).toBeVisible();
  return ['whose-button', 'whose-settings'];
}
export async function openSettingsByMore(page: Page): Promise<void> {
  for (const id of await steps(page)) await page.getByTestId(id).click();
}
/** The same route with Tab and Enter only. */
export async function tabToSettingsByMore(page: Page): Promise<void> {
  for (const id of await steps(page)) { await tabTo(page, id); await page.keyboard.press('Enter'); }
}
