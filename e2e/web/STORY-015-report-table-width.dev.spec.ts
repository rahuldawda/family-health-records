// STORY-015 AC3 (developer test, design section 143 on layout C): the values table with the longest content it has to hold ("No range on report" beside a long test name, a long unit) makes no
// sideways scroll from 900 to 1280, online and offline, stacked (its box under 54rem, about 1040 px of window) or drawn as a table. It stays a table element where it is drawn stacked. The widths
// around the stacking point are where Firefox and WebKit, with CI's wider system font, scrolled. The qa-lead's acceptance specs are separate files.
import { expect, test } from '@playwright/test';
import { ROWS, type RowSpec } from '../support/seed-review-data.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, docOf, idOf, seedReviewWorld } from './support/review.ts';

const tg = ROWS.find((r) => r.key === 'TG')!;
const rows: RowSpec[] = [
  // no printed range: the range column says nothing and the pill says "No range on report"
  ...ROWS.map((r) => (r.key === 'TG' ? { ...r, text: 'Triglycerides 150 mg/dL', value: '150', norm: 150, refText: null, low: null, high: null } : r)),
  // a long unit
  { ...tg, key: 'LONGUNIT', box: [0.1, 0.65, 0.8, 0.03], text: 'eGFR 92 mL/min/1.73 m2', marker: null, value: '92', unit: 'mL/min/1.73 m2', norm: 92, unitNorm: 'mL/min/1.73 m2', refText: null, low: null, high: null },
];

for (const width of [900, 980, 1024, 1039, 1040, 1100, 1184, 1280]) {
  for (const offline of [false, true]) {
    test(`STORY-015 AC3 ${width}${offline ? ' offline' : ''}: a report with no range and a long unit makes no sideways scroll, and the values are one list to choose from (web)`, async ({ page, context }) => {
      requireEnv();
      const w = await seedReviewWorld(db(), { rows });
      await page.setViewportSize({ width, height: 800 });
      await signInAs(page, 'owner');
      await page.goto(`/reports/${docOf(w, 'A')}`);
      await expect(T(page, `report-value-status-${idOf(w, 'TG')}`).first()).toHaveText('No range on report');
      await expect(T(page, `report-value-value-${idOf(w, 'LONGUNIT')}`)).toHaveText('92');
      await expect(T(page, `report-value-${idOf(w, 'LONGUNIT')}`)).toContainText('mL/min/1.73 m2');
      if (offline) { await context.setOffline(true); await expect(T(page, 'report-open-offline')).toHaveText('Needs a connection'); }
      await expect(T(page, 'report-values')).toHaveAttribute('role', 'listbox');
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      // and nothing is wider than its row
      expect(await T(page, 'report-values').locator('[role="option"]').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
    });
  }
}
