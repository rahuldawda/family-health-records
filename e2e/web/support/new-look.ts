// Playwright helpers for the new look of the web app (STORY-133; docs/design/look/components.md section 9), for tests that were written for the look before. In Standard a value of a report has its ways ("See on report", "Correct")
// under its row on a phone, and above and in the paper on a laptop; one test has its results as a list, and the chart with points to press is behind "Add a test". Calm is as it was.
import { expect, type Locator, type Page } from '@playwright/test';
import type { Db } from '../../support/seed.ts';
import { chooseLookSql } from './look.ts';

/** This account has chosen Calm: the cards of Home and of a report are there as they were before the new look. Call it before the page is opened. */
export const inCalm = (database: Db, userId: string): Promise<unknown> => database.exec(chooseLookSql(userId, 'calm'));

/** Where the layout of a phone ends; the sizes for a mouse begin here in Standard (STORY-128). */
export const LAPTOP = 768;
/** The least height of a control in Standard at this width: 48 px on a phone, 36 px for a mouse. */
export const least = (width: number, phone = 48): number => (width >= LAPTOP ? 36 : phone);

/** What the family list on a laptop says of a person who has a sign-in. */
export const ROLE_WORD = { owner: 'Owner', caregiver: 'Caregiver', member: 'Member', viewer: 'Viewer' } as const;
/** A phone in Standard: Settings and Activity stand behind the name on Home. */
export async function behindName(page: Page, item: 'settings' | 'activity'): Promise<void> {
  if (!(await page.getByTestId('home-title').count())) await page.getByTestId('nav-home').click();
  await page.getByTestId('whose-button').click();
  await page.getByTestId(`whose-${item}`).click();
}
/** From Home in Standard: chooses this person, then opens the emergency card, which is the card of the person Home shows. */
export async function openCardOf(page: Page, profileId: string): Promise<void> {
  await page.getByTestId('whose-button').click();
  await page.getByTestId(`whose-row-${profileId}`).click();
  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);
  await page.getByTestId('home-emergency').click();
  await expect(page.getByTestId('ec-title')).toBeVisible();
}

/** The owner opens the approval of the child that waits: beside its row on a phone, on a laptop in the part beside the list, once the child is chosen. */
export async function openApproval(page: Page): Promise<void> {
  const approve = page.locator('[data-testid^="family-approve-"]'); const waiting = page.locator('[data-testid^="family-waiting-"]').first();
  await expect(waiting).toBeVisible();
  if (!(await approve.count())) await waiting.click();
  await approve.first().click();
}
/** The same, as far as the button, with the keyboard only: the list is one stop, and the arrow keys go through it. */
export async function chooseWaitingByKeys(page: Page, tabTo: (page: Page, testId: string) => Promise<void>): Promise<string> {
  const first = (await page.locator('[role="option"][data-testid^="family-person-"]').first().getAttribute('data-testid'))!;
  await tabTo(page, first);
  const approve = page.locator('[data-testid^="family-approve-"]');
  for (let i = 0; i < 20 && !(await approve.count()); i++) await page.keyboard.press('ArrowDown');
  return (await approve.first().getAttribute('data-testid'))!;
}

/** Brings the two ways of one value of a report on the screen. Says which layout it is. */
async function toValue(page: Page, id: string): Promise<'phone' | 'laptop' | 'calm'> {
  await expect(page.getByTestId('report-values')).toBeVisible();
  const row = page.getByTestId(`report-value-open-${id}`);
  if (await row.count()) { if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click(); return 'phone'; }
  const option = page.locator(`[role="option"][data-testid="report-value-${id}"]`);
  if (await option.count()) { await option.click(); return 'laptop'; }
  return 'calm';
}
/** "See on report" of one value: the button, or on a laptop the paper itself, which opens large. */
export async function seeButton(page: Page, id: string): Promise<Locator> {
  const look = await toValue(page, id);
  return page.getByTestId(look === 'laptop' ? 'report-paper-open' : `report-value-see-${id}`);
}
/** "Correct" of one value. */
export async function correctButton(page: Page, id: string): Promise<Locator> { await toValue(page, id); return page.getByTestId(`report-value-change-${id}`); }
/** "Correct" of the first value that has one. */
export async function firstCorrect(page: Page): Promise<Locator> {
  await expect(page.getByTestId('report-values')).toBeVisible();
  const change = page.locator('[data-testid^="report-value-change-"]').first();
  // a value that waits has no "Correct": the next one is tried
  for (const row of await page.locator('[data-testid^="report-value-open-"], [data-testid="report-values"] [role="option"]').all()) { if (await change.count()) break; await row.click(); }
  return change;
}
/** What has the focus when the person comes back from the page of a value: what opened it, or on a laptop the row. */
export async function afterBack(page: Page, id: string): Promise<string> {
  await expect(page.getByTestId('report-values')).toBeVisible();
  return (await page.locator('[role="option"]').count()) ? `report-value-${id}` : `report-value-see-${id}`;
}
/** On the page of one test: to the chart with points to press, where the page is the list of its results. */
export async function toPoints(page: Page): Promise<void> {
  if (!(await page.getByTestId('trend-results').count())) return;
  await page.getByTestId('trend-add').click(); await page.getByTestId('trend-add-close').click();
  await expect(page.getByTestId('trend-results')).toHaveCount(0);
}
