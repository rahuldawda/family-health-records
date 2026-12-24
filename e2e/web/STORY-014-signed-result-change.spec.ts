// STORY-014 acceptance (qa-lead, 24 Dec 2026), web against the real stack: a result printed with a sign keeps it through "Values to check". What is in the database is what is asserted. Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld, statusOf, valueRow, type World } from './support/review.ts';
import { ROWS, type RowSpec } from '../support/seed-review-data.ts';

const ldl = ROWS.find((r) => r.key === 'LDL')!;
const rows: RowSpec[] = [
  { ...ldl, key: 'LT', text: 'LDL Cholesterol <50 mg/dL 150 - 199', value: '<50', norm: null, unitNorm: null },
  { ...ldl, key: 'LTU', box: [0.1, 0.4, 0.8, 0.03], text: 'Sample row <40 ??', marker: null, value: '<40', unit: null, norm: null, unitNorm: null, refText: null, low: null, high: null },
];
let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedReviewWorld(db(), { rows }); });

const saved = async (page: Page, key: string) => {
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  await expect.poll(() => statusOf(db(), idOf(w, key))).toBe('confirmed');
  return valueRow(db(), idOf(w, key));
};

test('STORY-014 "<50" changed to 60: the number field holds 50 with "Less than" chosen, and "<60" is stored, never 60 (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LT'));
  await T(page, 'review-no').click();
  await expect(T(page, 'review-change-value')).toHaveValue('50');
  await expect(page.getByLabel('Sign before the number')).toHaveValue('<');
  // a sign typed with the number is refused and nothing is written
  await T(page, 'review-change-value').fill('<60');
  await T(page, 'review-change-save').click();
  await expect(T(page, 'review-change-value-error')).toHaveText('Enter only the number. Choose the sign below.');
  expect((await valueRow(db(), idOf(w, 'LT'))).status).toBe('pending');
  await T(page, 'review-change-value').fill('60');
  await T(page, 'review-change-save').click();
  const row = await saved(page, 'LT');
  expect(row.valueOriginal).toBe('<60');
  expect(row.valueNormalised).toBe('');
});

test('STORY-014 a signed row whose test was not read: the sign is kept when the person names the test and saves (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LTU'));
  await expect(T(page, 'unreadable-value')).toHaveValue('40');
  await expect(page.getByLabel('Sign before the number')).toHaveValue('<');
  await T(page, 'unreadable-test').fill('ldl');
  await T(page, 'unreadable-test-option-LDL_C').click();
  await T(page, 'unreadable-unit').selectOption('mg/dL');
  await T(page, 'unreadable-save').click();
  const row = await saved(page, 'LTU');
  expect(row.valueOriginal).toBe('<40');
  expect(row.valueNormalised).toBe('');
  expect(row.markerCode).toBe('LDL_C');
});
