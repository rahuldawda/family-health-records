// STORY-013 AC-8 on the web (S5-A11), against the real stack: a digital report with 10 confident and 2 doubtful values is saved; Home shows "2 values to check", and the confident marker's trend already has the new point.
// O1 (owner decision, 22 Dec 2026): confident values from digital PDFs are auto-accepted above the floors in packages/core/src/extraction/thresholds.json, and only values below the floor reach Values to check. The rows are routed here
// with the SHIPPED floors (`routeValue`, seed-review-data.ts `routedFx22`), so the test needs the digital floor to be set and fails with a plain message if it is not. The routing itself (every case of source, origin, unit, marker) is STORY-013.routing.test.ts.
// "Checked" on Home means chart-eligible (confirmed or auto_accepted): with O1 the 10 accepted values are what makes Home the normal screen (NAVIGATION 11.4 state 4), so the card shows beside them. Nothing is confirmed by a person here.
// Serial by decision (team lead, 22 Dec 2026): this file's tests run one after the other. No switch is turned on or off: the rows are inserted as the table owner, as the upload stores them once the server accepts auto-accepted rows.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { expectNoAxe, expectTabState, openTest, openTrends, pointIds } from './support/trends.ts';
import { T, openList, sizeWords, start } from './support/review.ts';
import { IDS } from '../support/seed.ts';
import { ROWS, seedRouting, seedReviewData } from '../support/seed-review-data.ts';
import { shippedThresholds } from '../../packages/core/src/extraction/route.ts';

test.describe.configure({ mode: 'serial' });

let routed: Awaited<ReturnType<typeof seedRouting>>;
let ownerId: string;
test.beforeEach(async () => {
  requireEnv();
  const fam = await seedFamily(db(), ['member', 'viewer']);
  ownerId = fam.owner.userId;
  routed = await seedRouting(db(), { identity: 'owner', profile: IDS.ownerProfile });
});

test('STORY-013 AC-8 O1 the digital floor is set: the shipped thresholds can auto-accept a confident value (without it nothing is accepted and this story cannot be proved)', () => {
  expect(shippedThresholds.autoAccept.digital, 'packages/core/src/extraction/thresholds.json autoAccept.digital').not.toBeNull();
  expect(routed.accepted).toBe(10); expect(routed.waiting).toBe(2);
});

test('STORY-013 AC-8 Home shows "2 values to check" with the card, and the 10 accepted values are not part of that number', async ({ page }) => {
  await signInAs(page, 'owner');
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, 'review-card')).toBeVisible();
  await expect(T(page, 'review-card').getByRole('heading')).toHaveText('2 values to check'); // the count is the heading
  await expect(T(page, 'review-card-count')).toHaveText('2 values to check');
  await expect(T(page, 'review-card-check')).toHaveText('Check them');
  await expect(T(page, 'review-card-check')).not.toHaveAttribute('aria-disabled', 'true');
  // never together with the waiting panel: some values are chart-eligible, so Home is the normal screen
  await expect(T(page, 'summary-waiting')).toHaveCount(0);
});

test('STORY-013 AC-8 the trend of a confident marker already has the new point (and the doubtful markers have none)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openTrends(page); await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
  expect(await pointIds(page)).toEqual([routed.ids.LDL_C]);
  // the point is drawn as unverified (hollow, in words) until a person confirms it
  await expect(page.getByTestId(`trend-point-${routed.ids.LDL_C}`)).toHaveAttribute('aria-label', /unverified/i);
  // the two doubtful values are not on any chart: their tests have no row
  for (const marker of ['NEUT_PCT', 'LYMPH_PCT']) await expect(T(page, `trends-row-${marker}`), marker).toHaveCount(0);
  await expectNoAxe(page, 'trend with an accepted point');
});

test('STORY-013 AC-8 "Check them" on the card opens the page of the only report that waits, with its 2 doubtful values; Values to check lists that report with 0 of 2 checked', async ({ page }) => {
  await signInAs(page, 'owner');
  await expect(T(page, 'review-card-check')).toBeVisible();
  await T(page, 'review-card-check').click();
  await expect(T(page, 'check-title')).toHaveText('2 values to check');
  await expect(page.locator('[data-testid^="check-row-"]')).toHaveCount(2);
  for (const marker of ['NEUT_PCT', 'LYMPH_PCT'] as const) await expect(T(page, 'check-row-' + routed.ids[marker]), marker).toBeVisible();
  expect(await openList(page)).toBe('list');
  await expect(T(page, 'review-title')).toHaveText(sizeWords(routed.waiting));
  await expect(T(page, `review-report-${routed.docId}`)).toContainText('0 of 2 checked');
  await expect(T(page, 'review-explain')).toHaveCount(0);
  await expect(T(page, 'review-start')).toHaveText('Start checking');
  await start(page);
  await expect(T(page, 'review-check-progress')).toHaveText('1 of 2');
});

test('STORY-013 AC-8 answering the 2 doubtful values empties the card: after "Yes" on both and leaving, Home shows no card, and the 10 accepted values are untouched', async ({ page }) => {
  await signInAs(page, 'owner');
  await T(page, 'review-card-check').click();
  await T(page, 'check-one-by-one').click();
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-done')).toBeVisible();
  await T(page, 'review-done-close').click();
  await expect(T(page, 'home-title')).toBeVisible();
  await expect(T(page, 'review-card')).toHaveCount(0);
  await expect.poll(async () => {
    const rows = await db().rows(`select verification_status, count(*) from public.lab_values where profile_id = '${IDS.ownerProfile}' group by 1 order by 1`);
    return JSON.stringify(Object.fromEntries(rows.map((r) => [r[0], Number(r[1])])));
  }).toBe(JSON.stringify({ auto_accepted: routed.accepted, confirmed: routed.waiting }));
});

test('STORY-013 AC-8 with no value accepted (the floor not reached): every value waits, Home shows no card, and Trends has no point', async ({ page }) => {
  await seedFamily(db(), ['member', 'viewer']);
  await seedReviewData(db(), { identity: 'owner', verifier: ownerId, profile: IDS.ownerProfile, rows: ROWS.map((r) => ({ ...r, status: 'pending' as const })) });
  await signInAs(page, 'owner');
  await expect(T(page, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, 'review-card')).toHaveCount(0); // state 3 is the waiting panel of S5-B8, never the card
  await openTrends(page);
  await expect(T(page, 'trends-list')).toHaveCount(0);
  await expect(page.locator('[data-testid^="trends-row-"]')).toHaveCount(0);
});

test('STORY-013 AC-8 Calm: the card is full width with "Check them" at 64 dp for the owner who may answer; a Viewer gets none', async ({ page, browser, baseURL }) => {
  await db().exec(chooseLookSql(ownerId, 'calm'));
  await signInAs(page, 'owner');
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(T(page, 'review-card')).toBeVisible();
  const card = await T(page, 'review-card').boundingBox(); const btn = await T(page, 'review-card-check').boundingBox();
  expect(btn!.height).toBeGreaterThanOrEqual(64);
  expect(btn!.width).toBeGreaterThanOrEqual(card!.width * 0.8); // full width of the card
  await expectNoAxe(page, 'Home card in Calm');
  const viewer = await browser.newContext(baseURL ? { baseURL } : {});
  const vp = await viewer.newPage();
  await signInAs(vp, 'viewer');
  await expect(T(vp, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn
  await expect(T(vp, 'summary-loading')).toHaveCount(0);
  await expect(T(vp, 'review-card')).toHaveCount(0);
  await viewer.close();
});

test('STORY-013 AC-8 a Member has no card for their own person (nothing of theirs waits) and none for the owner\'s person', async ({ page }) => {
  await signInAs(page, 'member');
  await expect(T(page, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, 'review-card')).toHaveCount(0);
});
