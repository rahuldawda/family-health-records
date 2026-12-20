// Playwright helpers for STORY-072 (qa-lead, slice 4): the look-of-the-app step CM-1 and the database facts behind it.
// Test ids: docs/testing/SLICE4_ACCEPTANCE.md section S4-1. Synthetic people only.
import { expect, type Page } from '@playwright/test';

/** Presses through CM-1 with the given look (the step every person meets once, right after FS-1). */
export async function chooseLook(page: Page, mode: 'calm' | 'standard'): Promise<void> {
  await expect(page.getByTestId('look-screen')).toBeVisible();
  await page.getByTestId(`look-choice-${mode}`).check();
  const go = page.getByTestId('look-submit');
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  await go.click();
}

/** The account's look has been chosen (as if CM-1 had been done): for specs that start past setup. */
export const chooseLookSql = (userId: string, mode: 'calm' | 'standard') =>
  `update public.accounts set ui_mode = '${mode}', ui_mode_chosen_at = now() where id = '${userId}'`;
/** The account is back in front of CM-1. */
export const unchooseLookSql = (userId: string) => `update public.accounts set ui_mode = 'standard', ui_mode_chosen_at = null where id = '${userId}'`;
export const lookRow = (userId: string) =>
  `select ui_mode, (ui_mode_chosen_at is not null) from public.accounts where id = '${userId}'`;

/** What the page says its layout is: the app sets data-ui-mode on <html> and changes it in place (no reload). */
export const pageMode = (page: Page) => page.evaluate(() => document.documentElement.dataset.uiMode ?? '');
