// STORY-114 AC1, AC6, AC8, AC14 (qa-lead acceptance): "Correct" from a report's value list, and a signed result through three corrections against the real stack:
// the database, the list, the history and the chart's list must agree, and no plain number is stored while a sign is meant. Made-up people and values only.
import { correctButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, expectTabState, mainPoints, openTest, openTrends, seedTrendsWorld } from './support/trends.ts';

test.beforeEach(async () => { requireEnv(); await seedTrendsWorld(db()); });

const latest = () => mainPoints('LDL_C').at(-1)!;
const stored = async (id: string) => (await db().rows(`select value_original, coalesce(value_normalised::float8::text, '') from public.lab_values where id = '${id}'`))[0]!;

async function correct(page: Page, o: { value?: string; sign?: '' | '<' }): Promise<void> {
  await T(page, 'value-correct').click();
  if (o.value !== undefined) await T(page, 'correct-field').fill(o.value);
  if (o.sign !== undefined) await T(page, 'correct-sign').selectOption(o.sign);
  await T(page, 'correct-next').click();
  await T(page, 'reason-option-read_wrong').click();
  await T(page, 'reason-save').click();
  await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
}

test('STORY-114 from a report\'s list: "< 5" to 5, 5 to "< 5", "< 5" to "< 8" (web)', async ({ page }) => {
  const p = latest();
  await db().exec(`update public.lab_values set value_original = '< 5', value_normalised = null, unit_normalised = null, flag = null where id = '${p.id}'`);
  const doc = (await db().rows(`select document_id from public.lab_values where id = '${p.id}'`))[0]![0]!;
  await signInAs(page, 'owner');
  await page.goto(`/reports/${doc}`);
  await (await correctButton(page, p.id)).click();

  await correct(page, { sign: '' });
  expect(await stored(p.id)).toEqual(['5', '5']);
  await correct(page, { sign: '<' });
  expect(await stored(p.id)).toEqual(['<5', '']);
  await correct(page, { value: '8' });
  expect(await stored(p.id)).toEqual(['<8', '']);

  await T(page, 'value-back').click();
  await expect(T(page, `report-value-value-${p.id}`)).toContainText('<8');
  await expect(T(page, `report-value-${p.id}`)).toContainText('Corrected');
  expect(await db().rows(`select before->>'value_original', after->>'value_original' from public.change_history where lab_value_id = '${p.id}' order by at`)).toEqual([['< 5', '5'], ['5', '<5'], ['<5', '<8']]);

  // the chart's list shows the same result, with its sign
  await openTrends(page);
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  await T(page, 'trend-list-toggle-1').click();
  const row = page.locator(`[data-testid="trend-row-change-${p.id}"]`);
  await expect(row).toBeVisible();
  await expect(page.locator(`[aria-label*="under 8"][aria-label$=", corrected"]`)).toHaveCount(1);
});

for (const role of ['member', 'viewer'] as const) {
  test(`STORY-114 AC8 a ${role} on the owner's report (web)`, async ({ page }) => {
    const p = latest();
    const doc = (await db().rows(`select document_id from public.lab_values where id = '${p.id}'`))[0]![0]!;
    await signInAs(page, role);
    await page.goto(`/reports/${doc}`);
    await expect(T(page, `report-value-${p.id}`)).toBeVisible();
    await expect(T(page, `report-value-change-${p.id}`)).toHaveCount(0);
  });
}
