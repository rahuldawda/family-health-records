// STORY-108 (S5-A12), OD-036: the web build ships with auto-accept ON and the SERVER switch is the one real switch. With the server off, what a person sees follows what the server stored:
// every value waits, "Values to check" lists the report, Trends draws none, and no screen says that a value was added to Trends. Needs the local stack. Synthetic fixtures only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { FX, fxFolder, reviewOf, save, seedWorld } from './support/suggestions.ts';

const shipped = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/core/src/extraction/thresholds.json'), 'utf8')) as { autoAcceptOn?: boolean };

// put the server switch back as it was, for the specs that follow
let serverWas = '';
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); serverWas = (await db().rows('select auto_accept_enabled from app.settings'))[0]![0]!; });
test.afterEach(async () => { await db().exec(`update app.settings set auto_accept_enabled = '${serverWas}'::boolean`); });

test('STORY-108 AC4 with the server switch off every value of a digital report is in Values to check, no chart draws one, and no screen says one is in Trends', async ({ page }) => {
  // the control: with the device off too, this would prove nothing about the server
  expect(shipped.autoAcceptOn, 'the web build has auto-accept on').toBe(true);
  const w = await seedWorld(); await db().exec('update app.settings set auto_accept_enabled = false');
  await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
  await save(page);
  const rows = await db().rows('select document_id, verification_status from public.lab_values');
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.filter((r) => r[1] !== 'pending')).toEqual([]);
  await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${rows.length} values`);
  await expect(page.getByTestId('upload-values-trends')).toHaveCount(0);

  // the report is for Test Patient A: choose them once, the choice is kept across the screens below
  await page.goto('/');
  await openSheet(page); await pickPerson(page, w.patientA, (await db().rows(`select full_name from public.profiles where id = '${w.patientA}'`))[0]![0]!);
  await page.goto('/values-to-check');
  await expect(page.getByTestId(`review-report-${rows[0]![0]}`)).toContainText(String(rows.length));

  await page.goto(`/reports/${rows[0]![0]}`);
  await expect(page.getByTestId('report-check')).toHaveText(`${rows.length} values to check`);
  await expect(page.locator('main')).not.toContainText(/\b(is|are) in Trends|values? in Trends, unverified/);

  await page.goto('/trends');
  await expect(page.getByTestId('trends-waiting')).toContainText(`${rows.length} values`);
  await expect(page.locator('[data-testid^="trends-row-"]')).toHaveCount(0);
});
