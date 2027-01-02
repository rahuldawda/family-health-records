// STORY-120 OD-046 (qa-lead, 25 Dec 2026) on the built web app: while a value waits, "Values to check" stands above the results; on the wide Standard page it stays beside them; when nothing waits it is gone;
// and Home does not jump after the last value is checked: no drawn frame of the results has the card. A save the server refused keeps the card. Another person's count does not change.
// Needs local Supabase. Synthetic people only (support/review.ts, support/seed-review-data.ts). Waits are on state; the one delay makes the count's answer slow, so that a stale card would be drawn.
import { expect, test, type Page, type Route } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { T, checkReady, idOf, seedReviewWorld, type World } from './support/review.ts';
import { ROWS, seedReviewData } from '../support/seed-review-data.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(120_000);

/** One value a person has confirmed and one that waits, on the owner's own person: checking it is checking the last one. */
const LAST = ROWS.filter((r) => r.key === 'CHOL' || r.key === 'LDL');
const seed = (look: 'standard' | 'calm') => seedReviewWorld(db(), { rows: LAST, calm: look === 'calm' });
const COUNTS = '**/rest/v1/rpc/trends_counts';
const SAVE = '**/rest/v1/lab_values*';
const box = async (page: Page, id: string) => (await T(page, id).boundingBox())!;
/** True when `a` comes before `b` in the document, which is the order it is read in. */
const readsBefore = (page: Page, a: string, b: string) => page.evaluate(([x, y]) => !!(document.querySelector(`[data-testid="${x}"]`)!.compareDocumentPosition(document.querySelector(`[data-testid="${y}"]`)!) & Node.DOCUMENT_POSITION_FOLLOWING), [a, b] as const);
async function home(page: Page) {
  await expect(T(page, 'summary-out').first()).toBeVisible({ timeout: 45_000 });
  await expect(T(page, 'home-results-loading')).toHaveCount(0);
}

for (const [look, width] of [['standard', 360], ['standard', 768], ['calm', 360], ['calm', 1280]] as const) {
  test(`STORY-120 OD-046 ${look} Home at ${width}: while a value waits the card stands above the results, below the emergency card, and is read in that order`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await seed(look);
    await signInAs(page, 'owner');
    await home(page);
    await expect(T(page, 'review-card-count')).toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');
    const [emergency, card, summary] = [await box(page, 'home-emergency'), await box(page, 'review-card'), await box(page, 'summary')];
    // from 768 px in Standard it stands in the top line, left of "Emergency card" (STORY-133)
    const line = look === 'standard' && width === 768;
    if (!line) expect(emergency.y + emergency.height).toBeLessThanOrEqual(card.y);
    expect(card.y + card.height).toBeLessThanOrEqual(summary.y);
    expect(await readsBefore(page, 'home-emergency', 'review-card')).toBe(!line);
    expect(await readsBefore(page, 'review-card', 'summary')).toBe(true);
  });
}

test('STORY-120 OD-046 wide Standard Home at 1280: the card is in the top line, left of "Emergency card", and neither the results nor "Emergency card" move or grow for it; when nothing waits it is gone', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const w = await seed('standard');
  await signInAs(page, 'owner');
  await home(page);
  await expect(T(page, 'review-card')).toBeVisible();
  const [card, summary, emergency] = [await box(page, 'review-card'), await box(page, 'summary'), await box(page, 'home-emergency')];
  expect(card.x + card.width).toBeLessThanOrEqual(emergency.x);
  expect(card.y + card.height).toBeLessThanOrEqual(summary.y);
  expect(await readsBefore(page, 'review-card', 'summary')).toBe(true);
  await db().exec(`update public.lab_values set verification_status = 'confirmed', verified_by = '${w.fam.owner.userId}', verified_at = now() where id = '${idOf(w, 'LDL')}'`);
  await page.reload();
  await home(page);
  await expect(T(page, 'review-card')).toHaveCount(0);
  expect((await box(page, 'summary')).y).toBe(summary.y);
  expect((await box(page, 'home-emergency')).height).toBe(emergency.height);
});

// ------------------------------------------------------------------------------------------------ after a check: what Home draws, frame by frame
interface Frame { card: boolean; /** Where the results start, or null while they are not on screen. */ top: number | null }
/** Records every frame Home is on screen, from its first drawing on: is the card in it, and where do the results start. */
const record = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __frames: Frame[] };
  w.__frames = [];
  const shown = (id: string) => [...document.querySelectorAll(`[data-testid="${id}"]`)].find((e) => e.getClientRects().length > 0);
  const step = () => {
    const summary = shown('summary');
    if (shown('home-title')) w.__frames.push({ card: !!shown('review-card'), top: summary ? Math.round(summary.getBoundingClientRect().top + window.scrollY) : null });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});
const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);
const slowCounts = (page: Page) => page.route(COUNTS, async (route: Route) => { await new Promise((r) => setTimeout(r, 1500)); await route.fallback(); });
/** Home has the card with one value; the value is answered "Yes"; the review says it is done. */
async function checkTheLastValue(page: Page): Promise<void> {
  await home(page);
  await T(page, 'review-card-check').click();
  await T(page, 'check-one-by-one').click();
  await checkReady(page);
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-done')).toBeVisible();
}
/** Waits until Home is drawn and its count has been read again, then two more frames. */
async function leaveAndSettle(page: Page, leave: () => Promise<void>): Promise<Frame[]> {
  await slowCounts(page);
  await record(page);
  const read = page.waitForResponse((r) => r.url().includes('/rpc/trends_counts') && r.request().method() === 'POST', { timeout: 30_000 });
  await leave();
  await read;
  await home(page);
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const got = await frames(page);
  expect(got.filter((f) => f.top !== null).length, 'frames with results were drawn').toBeGreaterThan(0);
  return got;
}
const WAYS: Array<[string, (page: Page, look: 'standard' | 'calm') => Promise<void>]> = [
  ['"Done"', async (page) => { await T(page, 'review-done-close').click(); }],
  ['Back', async (page) => { await T(page, 'review-back').click(); }],
  // the answer is sent on the way to Trends; Home is opened once the server has it
  ['a tab switch', async (page, look) => { await T(page, look === 'calm' ? 'calm-tab-home' : 'nav-home').click(); }],
];
for (const look of ['standard', 'calm'] as const) {
  for (const [way, leave] of WAYS) {
    test(`STORY-120 OD-046 ${look}: after the last check, back on Home by ${way}, no frame of Home has the card and the results do not jump`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await seed(look);
      await signInAs(page, 'owner');
      await checkTheLastValue(page);
      if (way === 'a tab switch') {
        const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/lab_values') && r.request().method() === 'PATCH');
        await T(page, 'review-see-trends').click();
        expect((await saved).ok()).toBe(true);
      }
      const got = await leaveAndSettle(page, () => leave(page, look));
      expect(got.filter((f) => f.card), 'frames with the card').toEqual([]);
      expect([...new Set(got.flatMap((f) => (f.top === null ? [] : [f.top])))], 'where the results started, frame by frame').toHaveLength(1);
      await expect(T(page, 'review-card')).toHaveCount(0);
    });
  }

  test(`STORY-120 OD-046 ${look}: a save the server refused keeps the card on Home, in the first drawing too`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seed(look);
    await signInAs(page, 'owner');
    let refused = 0;
    await page.route(SAVE, async (route) => {
      if (route.request().method() !== 'PATCH') { await route.fallback(); return; }
      refused++;
      await route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    });
    await checkTheLastValue(page);
    const got = await leaveAndSettle(page, () => T(page, 'review-done-close').click());
    expect(refused).toBeGreaterThan(0);
    expect(got.filter((f) => f.top !== null && !f.card), 'frames with results and no card').toEqual([]);
    await expect(T(page, 'review-card-count')).toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');
  });
}

test('STORY-120 OD-046 checking the owner\'s last value changes no other person\'s count', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w: World = await seed('standard');
  const member = w.fam.members.member!;
  // the member's own person already has one value that waits; a checked one beside it gives that person a card too
  const checked = ROWS.filter((r) => r.key === 'CHOL').map((r) => ({ ...r, key: 'OWNCHOL' }));
  await seedReviewData(db(), { identity: 'owner', verifier: w.fam.owner.userId, profile: member.profileId, rows: checked, salt: 7 });
  await signInAs(page, 'owner');
  await home(page);
  await openSheet(page);
  await pickPerson(page, member.profileId, member.name);
  await expect(T(page, 'review-card-count')).toHaveText('1 value to check');
  await openSheet(page);
  await pickPerson(page, w.fam.owner.profileId, w.fam.owner.name);
  await checkTheLastValue(page);
  await T(page, 'review-done-close').click();
  await home(page);
  await expect(T(page, 'review-card')).toHaveCount(0);
  await openSheet(page);
  await pickPerson(page, member.profileId, member.name);
  await expect(T(page, 'review-card-count')).toHaveText('1 value to check');
});
