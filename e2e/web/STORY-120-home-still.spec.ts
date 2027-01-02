// STORY-120 AC3, AC4, AC6 on the built web app: with the summary's answer held back, Home shows the emergency card and one "Loading results" line and nothing to press below; when the
// answer arrives the results are drawn and the emergency card has not moved. Needs local Supabase. Synthetic people only (support/summary-data.ts). Waits are on state, never on time.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { beginSignIn } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectSummaryState, seedSummaryWorld } from './support/summary.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(90_000);

for (const [look, width] of [['standard', 360], ['standard', 1280], ['calm', 360], ['calm', 1280]] as const) {
  test(`STORY-120 AC3 AC4 AC6 ${look} Home at ${width}: a held answer moves nothing when it arrives`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const w = await seedSummaryWorld(db());
    if (look === 'calm') await db().exec(chooseLookSql(w.fam.owner.userId, 'calm'));
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rest/v1/rpc/chart_values', async (route) => { await held; await route.continue(); });
    await beginSignIn(page, 'owner');
    await expect(T(page, 'home-results-loading')).toBeVisible({ timeout: 45_000 });
    const card = T(page, 'home-emergency');
    await expect(card).toBeVisible();
    if (look === 'calm') { await expect(T(page, 'review-card')).toBeHidden(); await expect(T(page, 'add-report')).toBeHidden(); }
    const before = await card.boundingBox();
    release();
    await expectSummaryState(page, 'content');
    await expect(T(page, 'home-results-loading')).toHaveCount(0);
    expect(await card.boundingBox()).toEqual(before);
    // AC1: the card ends above the summary; on the wide Standard page "Values to check" stands left of it in the same line (STORY-133)
    const summary = (await T(page, 'summary').boundingBox())!;
    expect(before!.y + before!.height).toBeLessThanOrEqual(summary.y);
    if (look === 'standard' && width === 1280) { const check = (await T(page, 'review-card').boundingBox())!; expect(check.x + check.width).toBeLessThanOrEqual(before!.x); expect(check.y + check.height).toBeLessThanOrEqual(summary.y); }
  });

  // "Add a report" is late when the family's people are: who may add is read from the same rows. The drop area comes with the button.
  test(`STORY-120 AC3 AC6 ${look} Home at ${width}: a late "Add a report" comes with the results and moves nothing above it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const w = await seedSummaryWorld(db());
    if (look === 'calm') await db().exec(chooseLookSql(w.fam.owner.userId, 'calm'));
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rest/v1/profiles*', async (route) => { if (route.request().method() === 'GET') await held; await route.fallback(); });
    await beginSignIn(page, 'owner');
    await expect(T(page, 'home-results-loading')).toBeVisible({ timeout: 45_000 });
    const card = T(page, 'home-emergency');
    await expect(card).toBeVisible();
    if (look === 'calm' || width === 1280) await expect(T(page, 'add-report')).toBeHidden();
    const before = await card.boundingBox();
    release();
    await expect(T(page, 'add-report')).toBeVisible();
    await expectSummaryState(page, 'content');
    await expect(T(page, 'home-results-loading')).toHaveCount(0);
    expect(await card.boundingBox()).toEqual(before);
  });
}
