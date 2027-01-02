// STORY-114 (developer tests): "Correct" in a report's list (AC1), and a result with a sign against the real stack (OD-037). Made-up people and values only.
import { correctButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectTabState, mainPoints, openTest, openTrends, seedTrendsWorld, type World } from './support/trends.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

const latest = () => mainPoints('LDL_C').at(-1)!;
const stored = async (id: string) => (await db().rows(`select value_original, coalesce(value_normalised::text, ''), coalesce(flag, '') from public.lab_values where id = '${id}'`))[0]!;
const reportOf = async (id: string) => (await db().rows(`select document_id from public.lab_values where id = '${id}'`))[0]![0]!;

async function saveAs(page: Page, o: { value?: string; sign?: '' | '<' | '>' }): Promise<void> {
  await T(page, 'value-correct').click();
  await expect(T(page, 'correct-title')).toBeFocused();
  if (o.value !== undefined) await T(page, 'correct-field').fill(o.value);
  if (o.sign !== undefined) await T(page, 'correct-sign').selectOption(o.sign);
  await T(page, 'correct-next').click();
  await T(page, 'reason-option-read_wrong').click();
  await T(page, 'reason-save').click();
  await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
}

test('STORY-114 AC1, AC6 from a report\'s list: a number becomes "<5", then "<8", then 8; the list and the database agree (web)', async ({ page }) => {
  const p = latest();
  const doc = await reportOf(p.id);
  await signInAs(page, 'owner');
  await page.goto(`/reports/${doc}`);
  const button = await correctButton(page, p.id);
  await button.click();
  await saveAs(page, { value: '5', sign: '<' });
  expect(await stored(p.id)).toEqual(['<5', '', '']);
  await T(page, 'value-back').click();
  await expect(T(page, 'value-sheet')).toHaveCount(0);
  await expect(T(page, `report-value-value-${p.id}`)).toContainText('<5');
  await expect(T(page, `report-value-${p.id}`)).toContainText('Corrected');
  await expect(button, 'focus returns to the button').toBeFocused();

  await button.click();
  await expect(T(page, 'value-nochart')).toHaveText('Not on the chart');
  await saveAs(page, { value: '8' });
  expect(await stored(p.id)).toEqual(['<8', '', '']);
  await saveAs(page, { sign: '' });
  expect((await stored(p.id))[0]).toBe('8');
  expect((await stored(p.id))[1]).not.toBe('');
  expect(await db().rows(`select before->>'value_original', after->>'value_original' from public.change_history where lab_value_id = '${p.id}' order by at`)).toEqual([[p.text, '<5'], ['<5', '<8'], ['<8', '8']]);
});

test('STORY-114 a test whose results all have a sign is still a list, with "Correct" on each row, also in Calm (web)', async ({ page }) => {
  await db().exec(`update public.lab_values set value_original = '<5', value_normalised = null, unit_normalised = null, flag = null where profile_id = '${w.main}' and marker_code = 'LDL_C'`);
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await signInAs(page, 'owner');
  await openTrends(page);
  await expectTabState(page, 'content');
  const row = T(page, 'trends-row-LDL_C');
  if (!(await row.count())) await T(page, 'trends-more').click();
  await row.click();
  await expect(T(page, 'trend-nochart-1')).toBeVisible();
  await T(page, `trend-row-change-${latest().id}`).click();
  await saveAs(page, { value: '87', sign: '' });
  expect((await stored(latest().id))[0]).toBe('87');
});

for (const role of ['viewer', 'member'] as const) {
  test(`STORY-114 AC8 a ${role} has no "Correct" on another person's report (web)`, async ({ page }) => {
    const p = latest();
    await signInAs(page, role);
    await page.goto(`/reports/${await reportOf(p.id)}`);
    await expect(T(page, `report-value-${p.id}`)).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-testid^="report-value-change-"]')).toHaveCount(0);
  });
}

test('STORY-114 AC1 the chart in Calm has "Correct" for the owner (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await signInAs(page, 'owner');
  await openTrends(page);
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await T(page, 'trend-list-toggle-1').click();
  await expect(T(page, `trend-row-change-${latest().id}`)).toBeVisible();
});
