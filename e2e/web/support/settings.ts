// STORY-120 AC2, STORY-128: Standard Home has no "Settings". On a phone it is More (in the navigation), then Settings; from 768 px it is the account at the end of the sidebar, then Settings.
// Calm keeps "Settings" in its top bar and does not use these.
import { expect, type Page } from '@playwright/test';
import { tabTo } from './family.ts';

/** The two steps to Settings at this width; waits until the navigation is there. */
async function steps(page: Page): Promise<[string, string]> {
  await expect(page.getByTestId('nav-more').or(page.getByTestId('account-open')).first()).toBeVisible();
  return (await page.getByTestId('account-open').isVisible()) ? ['account-open', 'account-settings'] : ['nav-more', 'more-settings'];
}
export async function openSettingsByMore(page: Page): Promise<void> {
  for (const id of await steps(page)) await page.getByTestId(id).click();
}
/** The same route with Tab and Enter only. */
export async function tabToSettingsByMore(page: Page): Promise<void> {
  for (const id of await steps(page)) { await tabTo(page, id); await page.keyboard.press('Enter'); }
}
