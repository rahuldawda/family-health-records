// STORY-120 AC2: Standard Home has no "Settings": it is More (in the navigation), then Settings. Calm keeps "Settings" in its top bar and does not use these.
import type { Page } from '@playwright/test';
import { tabTo } from './family.ts';

export async function openSettingsByMore(page: Page): Promise<void> {
  await page.getByTestId('nav-more').click();
  await page.getByTestId('more-settings').click();
}
/** The same route with Tab and Enter only. */
export async function tabToSettingsByMore(page: Page): Promise<void> {
  await tabTo(page, 'nav-more');
  await page.keyboard.press('Enter');
  await tabTo(page, 'more-settings');
  await page.keyboard.press('Enter');
}
