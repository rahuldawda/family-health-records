// STORY-122 AC13 (STORY-058, STORY-014, STORY-026, STORY-108 AC4), web: the answers for one person are held on their way while the reader changes to another person, then let go.
// A page may only ever show the values of the person it names. Made-up people and values (support/review.ts): the owner's own person has three reports, the member's has one with one waiting value.
import { expect, test, type Page, type Route } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { T, docOf, seedReviewWorld, type World } from './support/review.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(120_000); });

const SAVE = '/rest/v1/rpc/set_my_person_choice';
interface Who { id: string; name: string; doc: string; /** The ids of the values of that person. */ values: string[] }
const people = (w: World): { first: Who; second: Who } => ({
  first: { id: w.fam.owner.profileId, name: w.fam.owner.name, doc: docOf(w, 'A'), values: Object.values(w.data.ids) },
  second: { id: w.fam.members.member!.profileId, name: w.fam.members.member!.name, doc: w.memberOwn!.docs.A.id, values: Object.values(w.memberOwn!.ids) },
});

/** Holds every read about one person (by the id in its address or body) until `release`, which resolves when each held read has been answered or given up by the page. */
async function holdAnswersFor(page: Page, id: string): Promise<{ held: () => number; release: () => Promise<void> }> {
  const waiting: Array<() => void> = [];
  const ended: Promise<void>[] = [];
  let open = false;
  await page.route((u) => u.pathname.startsWith('/rest/v1/') && u.pathname !== SAVE, async (route: Route) => {
    const r = route.request();
    if (open || !(decodeURIComponent(r.url()).includes(id) || (r.postData() ?? '').includes(id))) { await route.fallback(); return; }
    await new Promise<void>((go) => waiting.push(go));
    const done = route.fetch().then((response) => route.fulfill({ response })).catch(() => undefined); // the page may have dropped this read: then nobody takes the answer
    ended.push(done);
    await done;
  });
  return { held: () => waiting.length, release: async () => { open = true; for (const go of waiting) go(); await expect.poll(() => ended.length).toBe(waiting.length); await Promise.all(ended); } };
}

/** From now on, notes each time the page names one person while it draws something of the other, even for one drawing. */
async function watchForMix(page: Page, name: string, other: string): Promise<() => Promise<string[]>> {
  await page.evaluate(({ name: n, other: o }) => {
    const seen: string[] = [];
    (window as unknown as { __mix: string[] }).__mix = seen;
    const look = () => {
      const says = [...document.querySelectorAll('[data-testid="whose-button"], [data-testid="review-person"], [data-testid="check-about"]')].some((e) => (e.textContent ?? '').includes(n));
      const drawn = document.querySelector(o);
      if (says && drawn) seen.push(drawn.getAttribute('data-testid') ?? '');
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  }, { name, other });
  return () => page.evaluate(() => (window as unknown as { __mix: string[] }).__mix);
}

// what only one of the two people has on each page
const PAGES = [
  { page: 'Home', path: '/', first: () => '[data-testid="summary-card-CHOL_TOTAL"]', second: () => '[data-testid="summary-waiting"]' },
  { page: 'Trends', path: '/trends', first: () => '[data-testid="trends-row-CHOL_TOTAL"]', second: () => '[data-testid="trends-waiting-check"]' },
  { page: 'Reports', path: '/reports', first: (p: Who) => `[data-testid="reports-row-${p.doc}"]`, second: (p: Who) => `[data-testid="reports-row-${p.doc}"]` },
];
for (const at of PAGES) {
  test(`STORY-122 AC13 ${at.page}: the first person's answers come after the change to the second; only the second person's are drawn (web)`, async ({ page }) => {
    const { first, second } = people(await seedReviewWorld(db(), { roles: ['member'] }));
    await signInAs(page, 'owner');
    const hold = await holdAnswersFor(page, first.id);
    await page.goto(at.path);
    await expect.poll(hold.held, 'a read for the first person is under way').toBeGreaterThan(0);
    const mixed = await watchForMix(page, second.name, at.first(first));
    await openSheet(page);
    await pickPerson(page, second.id, second.name);
    await expect(page.locator(at.second(second))).toBeVisible();
    await hold.release();
    await page.waitForTimeout(500); // the thing tested: what the page does after the late answers
    await expect(T(page, 'whose-button')).toContainText(second.name);
    await expect(page.locator(at.second(second))).toBeVisible();
    await expect(page.locator(at.first(first))).toHaveCount(0);
    expect(await mixed()).toEqual([]);
  });

  test(`STORY-122 AC13 ${at.page}: there and back while the second person's answers are under way; only the first person's are drawn (web)`, async ({ page }) => {
    const { first, second } = people(await seedReviewWorld(db(), { roles: ['member'] }));
    await signInAs(page, 'owner');
    await page.goto(at.path);
    await expect(page.locator(at.first(first))).toBeVisible();
    const hold = await holdAnswersFor(page, second.id);
    const mixed = await watchForMix(page, second.name, at.first(first));
    await openSheet(page);
    await pickPerson(page, second.id, second.name);
    await expect.poll(hold.held, 'a read for the second person is under way').toBeGreaterThan(0);
    await expect(page.locator(at.first(first)), 'nothing of the first person under the second name').toHaveCount(0);
    expect(await mixed()).toEqual([]);
    await openSheet(page);
    await pickPerson(page, first.id, first.name);
    await expect(page.locator(at.first(first))).toBeVisible();
    await hold.release();
    await page.waitForTimeout(500); // the thing tested: what the page does after the late answers
    await expect(T(page, 'whose-button')).toContainText(first.name);
    await expect(page.locator(at.first(first))).toBeVisible();
    await expect(page.locator(at.second(second))).toHaveCount(0);
  });
}

test('STORY-122 AC13 "Values to check": the first person\'s answers come after the change to the second; only the second person\'s are drawn (web)', async ({ page }) => {
  const { first, second } = people(await seedReviewWorld(db(), { roles: ['member'] }));
  await signInAs(page, 'owner');
  const hold = await holdAnswersFor(page, first.id);
  await page.goto('/values-to-check');
  await expect(T(page, 'review-loading')).toBeVisible();
  await expect.poll(hold.held, 'a read for the first person is under way').toBeGreaterThan(0);
  // this page has no list of people: Back to Home, the other person, and here again
  await T(page, 'review-back').click();
  // the second person has one report that waits, so "Check them" opens its page (STORY-127); the first person's would be seen as a report of the list, or as rows
  const ofFirst = [`[data-testid="review-report-${first.doc}"]`, ...first.values.map((id) => `[data-testid="check-row-${id}"]`)].join(', ');
  const ofSecond = second.values.map((id) => `check-row-${id}`);
  const rows = () => page.locator('li[data-testid^="check-row-"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')));
  const mixed = await watchForMix(page, second.name, ofFirst);
  await openSheet(page);
  await pickPerson(page, second.id, second.name);
  await T(page, 'summary-waiting-check').click();
  await expect(page).toHaveURL(new RegExp(`/values-to-check/report/${second.doc}$`));
  await expect.poll(rows).toEqual(ofSecond);
  await hold.release();
  await page.waitForTimeout(500); // the thing tested: what the page does after the late answers
  await expect(page).toHaveURL(new RegExp(`/values-to-check/report/${second.doc}$`));
  await expect(T(page, 'check-about')).toContainText(second.name);
  expect(await rows()).toEqual(ofSecond);
  await expect(page.locator(ofFirst)).toHaveCount(0);
  expect(await mixed()).toEqual([]);
});

// What the STORY-108 AC4 test met: an address opened while the choice is still being saved. The browser drops the save with the page, so the server still has the earlier person.
test('STORY-122 AC13 "Values to check" opened before the choice was saved: the earlier person, by name and with their own values, never one under the other (web)', async ({ page }) => {
  const { first, second } = people(await seedReviewWorld(db(), { roles: ['member'] }));
  await signInAs(page, 'owner');
  await page.goto('/');
  let saving = 0;
  const hold = async (): Promise<void> => { saving++; }; // never answered: the save is still on its way when the page goes
  await page.route(`**${SAVE}`, hold);
  await openSheet(page);
  await T(page, `whose-row-${second.id}`).click();
  await expect(T(page, 'whose-sheet')).toHaveCount(0);
  await expect.poll(() => saving).toBe(1);
  await page.goto('/values-to-check');
  await expect(T(page, 'review-person')).toContainText(first.name);
  await expect(T(page, `review-report-${first.doc}`)).toBeVisible();
  await expect(T(page, `review-report-${second.doc}`)).toHaveCount(0);
  // the same steps with the save ended: the person just picked
  await page.unroute(`**${SAVE}`, hold);
  await page.goto('/');
  await openSheet(page);
  await pickPerson(page, second.id, second.name);
  await page.goto('/values-to-check');
  await expect(T(page, 'review-person')).toContainText(second.name);
  await expect(T(page, `review-report-${second.doc}`)).toBeVisible();
  await expect(T(page, `review-report-${first.doc}`)).toHaveCount(0);
});
