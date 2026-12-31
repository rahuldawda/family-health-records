// STORY-114 (web): while a correction is saving, the browser's Back and Escape are off, so the answer still brings the new number behind the sheet. Synthetic people and values only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, expectTabState, mainPoints, openDetails, openTest, openTrends, point, seedTrendsWorld } from './support/trends.ts';

test('STORY-114 Back and Escape while "Saving...": the sheet stays, and the chart gets the new number (web)', async ({ page }) => {
  requireEnv();
  await seedTrendsWorld(db());
  await signInAs(page, 'owner');
  await openTrends(page);
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  const p = mainPoints('LDL_C').at(-1)!;
  await openDetails(page, p.id);
  await T(page, `trend-change-${p.id}`).click();
  await T(page, 'value-correct').click();
  await T(page, 'correct-field').fill('87');
  await T(page, 'correct-next').click();
  await T(page, 'reason-option-read_wrong').click();
  // the save waits until the keys and Back have been tried
  let go = () => {};
  const held = new Promise<void>((done) => { go = done; });
  await page.route('**/rest/v1/rpc/correct_reading', async (route) => { await held; await route.continue(); });
  await T(page, 'reason-save').click();
  await expect(T(page, 'reason-save')).toHaveText('Saving...');

  // Chrome closes a dialog by itself on the third Escape in a row, unless the page keeps the key
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Escape');
  await expect(T(page, 'reason-save'), 'Escape is off').toBeVisible();
  const onSheet = () => page.evaluate(() => (history.state as { fhrValue?: boolean } | null)?.fhrValue === true);
  await page.evaluate(() => new Promise<void>((done) => { window.addEventListener('popstate', () => done(), { once: true }); history.back(); }));
  await expect.poll(onSheet, 'the page stands on the sheet again').toBe(true);
  await expect(T(page, 'reason-save'), 'Back is off').toBeVisible();

  go();
  await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
  await page.goBack();
  await expect(T(page, 'value-sheet'), 'saved: Back closes it').toHaveCount(0);
  await expect(point(page, p.id)).toHaveAttribute('aria-label', /, 87 .*, corrected$/);
});
