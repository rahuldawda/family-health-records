// STORY-073 (design follow-ups on Trends at large text): the Calm Trends page has one side margin, not two, and a legend entry may wrap. Synthetic people only.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';

test('STORY-073 Calm Trends has no side padding of its own inside the Calm page, and a legend entry may wrap (web)', async ({ page }) => {
  requireEnv();
  const fam = await seedFamily(db(), []);
  await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
  await page.setViewportSize({ width: 320, height: 640 });
  await signInAs(page, 'owner');
  await page.goto('/trends');
  const trends = page.locator('section.calm-content.trends');
  await expect(trends).toBeVisible();
  expect(await trends.evaluate((s) => [getComputedStyle(s).paddingLeft, getComputedStyle(s).paddingRight])).toEqual(['0px', '0px']);
  // no value is seeded, so the entry is put there by hand: only its style is under test
  const wrap = await trends.evaluate((s) => { const b = s.appendChild(document.createElement('button')); b.className = 'trend-legend-entry'; return getComputedStyle(b).flexWrap; });
  expect(wrap).toBe('wrap');
});
