// STORY-028 on the web (S5-B8, qa-lead): the Home health summary against the real stack. Plan: docs/testing/s5/S5-B8.md. Ids and words: docs/design/contracts/S5-B8.md.
// AC-6 (200 percent zoom, no horizontal scrolling, axe contrast) is the criterion this file is named for; AC-1, AC-2, AC-3, AC-4 and AC-7 are proved in the browser as well (core and component tests hold the numbers).
// Synthetic people only (e2e/web/support/summary-data.ts). Key list and caps are READ from summary-config.json; expected cards are what core's build makes of the seeded rows, except the story's own numbers.
// Readiness: `whose-button` (two or more people), then `summary`, then `summary-loading` gone, then one content id. Needs local Supabase and the stand-in. The Playwright runs three browsers; the matrices that
// multiply by width, look and colour scheme run in Chromium only (as the slice 3 matrix does), and say so in their titles.
// The waiting and report counts come from `trends_counts` (POST): the page reads lab_values nowhere, and the privacy test below says so.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { grouped, homeGroups } from '../../packages/core/src/insights/home-groups.ts';
import { inCalm } from './support/new-look.ts';
import { db, requireEnv } from './support/app.ts';
import { beginSignIn, tabTo, type Family } from './support/family.ts';
import { color } from '../../packages/ui/src/tokens.ts';
import { chooseLookSql } from './support/look.ts';
import { browserState, openSheet, pickPerson } from './support/person.ts';
import { DATA, CANARY, NAMES, NS, SUMMARY_CONFIG, nameOf, nonKey, summaryId } from './support/summary-data.ts';
import {
  TRENDS_BUILT, T, cardIds, cardsOf, dropChartReads, expectSummaryAxeClean, expectSummaryState, failChartReads, holdChartReads, oracle, rgb, seedSummaryWorld, shortDate, textOf, tokenColor, tokenSize, watchApi, type World,
} from './support/summary.ts';
import { resize } from './support/viewport.ts';

let w: World;
const fam = (): Family => w.fam;
test.beforeEach(() => { requireEnv(); });
test.setTimeout(90_000); // seeding goes through the real join flow and the local stack is shared; waits below are on state, this is only the ceiling

/** Signs in as a role and, when a person other than the Home person is wanted, picks them in the sheet. Waits for the summary to settle in `state`. */
async function open(page: Page, role: 'owner' | 'caregiver' | 'member' | 'viewer', person?: { id: string; name: string }, state: Parameters<typeof expectSummaryState>[1] = 'content'): Promise<void> {
  await beginSignIn(page, role);
  await expect(page.getByTestId('home-title')).toBeVisible({ timeout: 45_000 });
  if (person) { await openSheet(page); await pickPerson(page, person.id, person.name); }
  await expectSummaryState(page, state);
}
const mainPerson = () => ({ id: w.main, name: fam().owner.name });

// ------------------------------------------------------------------------------------------------------------------------------------------------ AC-1, AC-4: the cards
test('STORY-028 AC-1 the owner\'s Home shows a card per key marker with the latest value, unit, date and range read from the seed, in config order; Out of range is first and holds the High potassium', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner');
  const s = oracle('main');
  expect(s.outAll.length, 'the seed has out-of-range cards').toBeGreaterThanOrEqual(3);
  for (const c of cardsOf(s)) {
    const id = c.code;
    await expect(T(page, `summary-name-${id}`)).toHaveText(nameOf(id));
    await expect(T(page, `summary-value-${id}`)).toHaveText(c.valueText);
    await expect(T(page, `summary-unit-${id}`)).toHaveText(c.unit);
    await expect(T(page, `summary-date-${id}`)).toHaveText(shortDate(c.date));
    if (c.low !== null || c.high !== null) await expect(T(page, `summary-range-${id}`)).toContainText('Report range');
    await expect(T(page, `summary-status-${id}-word`)).toHaveText({ high: 'High', low: 'Low', in_range: 'In range', no_range: 'No range on report', unclear: "Can't tell if High or Low" }[c.status]);
  }
  // the order: Latest results follows the config; Out of range is newest first
  expect(await cardIds(page, 'summary-latest')).toEqual(s.latest.map((c) => c.code));
  expect(await cardIds(page, 'summary-out')).toEqual(s.out.map((c) => c.code));
  const keysWithCards = SUMMARY_CONFIG.keyMarkers.filter((k) => s.latestAll.some((c) => c.code === k));
  expect(s.latestAll.map((c) => c.code)).toEqual(keysWithCards);
  // out first, then latest, in the page
  const [yOut, yLatest] = await Promise.all([T(page, 'summary-out').boundingBox(), T(page, 'summary-latest').boundingBox()]);
  expect(yOut!.y).toBeLessThan(yLatest!.y);
  await expect(T(page, 'summary-out-title')).toHaveText('Out of range');
  await expect(T(page, 'summary-latest-title')).toHaveText('Latest results');
});

test('STORY-028 AC-4 a High potassium (a numeric core marker that is not a key marker) is a card under Out of range and never under Latest results; a test is in exactly one section', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner');
  expect(SUMMARY_CONFIG.keyMarkers).not.toContain('K');
  await expect(T(page, 'summary-out').getByTestId('summary-card-K')).toHaveCount(1);
  await expect(T(page, 'summary-latest').getByTestId('summary-card-K')).toHaveCount(0);
  await expect(T(page, 'summary-status-K-word')).toHaveText('High');
  await expect(T(page, 'summary-status-K-icon-arrow_upward')).toBeVisible();
  const ids = await cardIds(page);
  expect(new Set(ids).size).toBe(ids.length);
  // a non-key marker that is in range has no card (the seed's pending TG and the in-range ones outside the list do not appear)
  expect(nonKey()).toContain('K');
});

test('STORY-028 AC-4 the status colour comes from a token: the computed colour of the word equals the token for High and for Low, they differ, and the word and the icon are there too', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner');
  // the word and its sign are in the colour of the status, on the card (components.md section 4; OD-068)
  const drawn = (code: string) => T(page, `summary-status-${code}-word`).evaluate((e) => {
    const pill = e.closest('.range-status')!;
    const word = getComputedStyle(e).color;
    const fill = getComputedStyle(pill.closest('.summary-panel')!).backgroundColor;
    const light = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map((v) => { const x = Number(v) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i]!, 0);
    const [a, b] = [light(word), light(fill)];
    return { word, fill, icon: getComputedStyle(pill.querySelector('svg')!).color, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
  });
  const high = await drawn('K');
  const low = await drawn('HDL_C');
  for (const [got, role] of [[high, 'statusHigh'], [low, 'statusLow']] as const) {
    expect(got.word, role).toBe(tokenColor(role));
    expect(got.fill, role).toBe(rgb(color.light.surfaceContainer));
    expect(got.icon, role).toBe(tokenColor(role));
    expect(got.contrast, `${role} word on the card`).toBeGreaterThanOrEqual(4.5);
  }
  expect(high.word).not.toBe(low.word);
  expect(high.icon).not.toBe(low.icon);
  await expect(T(page, 'summary-status-HDL_C-icon-arrow_downward')).toBeVisible();
  await expect(T(page, 'summary-status-HDL_C-word')).toHaveText('Low');
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ AC-2, AC-3
test('STORY-028 AC-2 AC-3 latest 130 and previous 145 mg/dL reads "Down 15 mg/dL since 10 Jan 2026" with a down icon; 6.9 then 7.2 reads "Up 0.3 % since 14 Jun 2025"; a single value reads "First result" with no icon; nothing says better or worse', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['change'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.change!, name: NAMES.change });
  await expect(T(page, 'summary-change-LDL_C')).toHaveText('Down 15 mg/dL since 10 Jan 2026');
  await expect(T(page, 'summary-change-LDL_C-icon-trending_down')).toBeVisible();
  await expect(T(page, 'summary-value-LDL_C')).toHaveText('130');
  await expect(T(page, 'summary-change-HBA1C')).toHaveText('Up 0.3 % since 14 Jun 2025');
  await expect(T(page, 'summary-change-HBA1C-icon-trending_up')).toBeVisible();
  await expect(T(page, 'summary-change-HGB')).toHaveText('First result');
  await expect(page.locator('[data-testid^="summary-change-HGB-icon"]')).toHaveCount(0);
  expect(await textOf(T(page, 'summary'))).not.toMatch(/\b(better|worse|improv\w*|normal for you|good|bad)\b/i);
  // the icon is decorative: hidden from screen readers
  const hidden = await T(page, 'summary-change-LDL_C-icon-trending_down').evaluate((e) => { for (let n: Element | null = e; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true') return true; return false; });
  expect(hidden).toBe(true);
});

test('STORY-028 AC-1 a value reported in mmol/L shows the display-unit number and "Reported as 3.7 mmol/L" and the converted range wording; the earlier value in mg/dL has the change computed in mg/dL', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['converted'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.converted!, name: NAMES.converted });
  const c = cardsOf(oracle('converted')).find((x) => x.code === 'LDL_C')!;
  await expect(T(page, 'summary-value-LDL_C')).toHaveText(c.valueText);
  await expect(T(page, 'summary-unit-LDL_C')).toHaveText('mg/dL');
  await expect(T(page, 'summary-reported-LDL_C')).toHaveText('Reported as 3.7 mmol/L');
  await expect(T(page, 'summary-range-LDL_C')).toContainText('converted from the printed');
  await expect(T(page, 'summary-change-LDL_C')).toContainText('mg/dL since 14 Mar 2025');
});

test('STORY-028 AC-7 an auto_accepted latest value shows the "Unverified" chip and a value whose report was deleted shows the "Source deleted" chip; a confirmed one shows neither', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['marks'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.marks!, name: NAMES.marks });
  await expect(T(page, 'summary-unverified-HDL_C')).toContainText('Unverified');
  await expect(T(page, 'summary-deleted-TG')).toContainText('Source deleted');
  await expect(T(page, 'summary-unverified-TG')).toHaveCount(0);
  await expect(T(page, 'summary-deleted-HDL_C')).toHaveCount(0);
  await expect(T(page, 'summary-card-TG')).toHaveAttribute('aria-label', /, source deleted$/);
  await expect(T(page, 'summary-card-HDL_C')).toHaveAttribute('aria-label', /, unverified$/);
  await expect(T(page, 'summary-see-HDL_C')).toHaveText('See on report');
  await expect(T(page, 'summary-see-TG'), 'its report was deleted: there is nothing to see').toHaveCount(0);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ AC-7 pending
test('STORY-028 AC-7 a person whose values are all waiting shows the waiting panel and no card and not "No results yet"; once a value is confirmed (by the service role) a reload shows its card and "2 more to check"', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['waiting'] });
  await open(page, 'owner', { id: w.people.waiting!, name: NAMES.waiting }, 'waiting');
  await expect(T(page, 'summary-waiting')).toContainText('3 values to check');
  await expect(T(page, 'summary-waiting-icon-pending_actions')).toBeAttached();
  expect(await cardIds(page)).toEqual([]);
  expect(await textOf(T(page, 'summary'))).not.toMatch(/no results yet/i);
  await expect(T(page, 'summary-waiting-check')).toHaveText('Check them');
  const first = summaryId('v', NS.waiting * 1000 + 1);
  await db().exec(`update public.lab_values set verification_status = 'confirmed', verified_by = '${fam().owner.userId}', verified_at = now() where id = '${first}'`);
  await page.reload();
  await expectSummaryState(page, 'content');
  await expect(T(page, 'summary-card-LDL_C')).toBeVisible();
  await expect(T(page, 'summary-out-none')).toBeVisible();
  await expect(T(page, 'review-card-count')).toHaveText('2 values to check');
});

test('STORY-028 AC-7 the owner\'s own pending value (TG) is never drawn as a card and is counted on the Values to check card', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  await expect(T(page, 'summary-card-TG')).toHaveCount(0);
  await expect(T(page, 'review-card-count')).toHaveText('1 value to check');
  await expect(T(page, 'review-card-check')).toHaveText('1 value to check'); // one button in the top line (STORY-133)
  await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
  expect(await textOf(T(page, 'summary'))).not.toContain('168');
});

for (const role of ['member', 'viewer'] as const) {
  test(`STORY-028 AC-7 a ${role} looking at a person whose values all wait sees "Waiting for <name> to check them." and no Check them button (web)`, async ({ page }) => {
    w = await seedSummaryWorld(db(), { with: ['waiting'] });
    await open(page, role, { id: w.people.waiting!, name: NAMES.waiting }, 'waiting');
    await expect(T(page, 'summary-waiting-by')).toHaveText(/^Waiting for .+ to check them\.$/);
    await expect(T(page, 'summary-waiting-check')).toHaveCount(0);
  });
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ states
test('STORY-028 the empty states: no reports gives "No reports yet" (and no button of the summary), reports with nothing read gives the S5-B7 words', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['reportsOnly'] });
  await open(page, 'owner', { id: w.people.empty!, name: NAMES.empty }, 'empty');
  await expect(T(page, 'summary-empty')).toHaveText('No reports yet');
  await expect(T(page, 'summary').locator('button, a')).toHaveCount(0);
  await openSheet(page); await pickPerson(page, w.people.reportsOnly!, NAMES.reportsOnly);
  await expectSummaryState(page, 'empty-read');
  await expect(T(page, 'summary-empty-read')).toHaveText('No results to show');
});

test('STORY-028 "No High or Low in the latest results." shows with no icon when values exist and none is High or Low, and is absent when something is out of range', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['other'] });
  await db().exec(`update public.lab_values set flag = null, ref_low = 30, ref_high = 9999 where profile_id = '${w.people.other}' and marker_code = '${CANARY.marker}'`);
  await open(page, 'owner', { id: w.people.other!, name: NAMES.other });
  await expect(T(page, 'summary-out-none')).toHaveText('No High or Low in the latest results.');
  await expect(T(page, 'summary-out-none-icon-check')).toHaveCount(0);
  await expect(T(page, 'summary-latest')).toBeVisible();
  await openSheet(page); await pickPerson(page, w.main, fam().owner.name);
  await expectSummaryState(page, 'content');
  await expect(T(page, 'summary-out-none')).toHaveCount(0);
});

test('STORY-028 the read fails with a server error: summary-error (role alert) and summary-retry, the rest of Home keeps working, and Retry loads the cards', async ({ page }) => {
  w = await seedSummaryWorld(db());
  const unfail = await failChartReads(page);
  await beginSignIn(page, 'owner');
  await expect(page.getByTestId('home-title')).toBeVisible({ timeout: 45_000 });
  await expectSummaryState(page, 'error');
  await expect(T(page, 'summary-error')).toHaveAttribute('role', 'alert');
  await expect(T(page, 'summary-error')).toContainText('This did not load.');
  await expect(T(page, 'home-title')).toBeVisible();
  await expect(T(page, 'whose-button')).toBeVisible();
  await unfail();
  await T(page, 'summary-retry').click();
  await expectSummaryState(page, 'content');
  await expect(T(page, 'summary-card-K')).toBeVisible();
});

test('STORY-028 offline and not loaded: summary-offline "Needs a connection" with Retry; when the connection returns it reads once by itself; the words "from the saved copy" never appear', async ({ page, context }) => {
  w = await seedSummaryWorld(db());
  const undrop = await dropChartReads(page);
  await beginSignIn(page, 'owner');
  await expect(page.getByTestId('home-title')).toBeVisible({ timeout: 45_000 });
  await expectSummaryState(page, 'offline');
  await expect(T(page, 'summary-offline')).toContainText('Needs a connection');
  await expect(T(page, 'summary-retry')).toBeVisible();
  expect(await textOf(T(page, 'summary'))).not.toMatch(/saved copy/i);
  await context.setOffline(true);
  await undrop();
  await context.setOffline(false);
  await expectSummaryState(page, 'content');
});

test('STORY-028 offline after the summary is drawn: the cards stay and the offline banner shows; nothing claims to be a saved copy', async ({ page, context }) => {
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  await context.setOffline(true);
  await expect(T(page, 'offline-banner')).toBeVisible();
  await expect(T(page, 'summary-card-K')).toBeVisible();
  expect(await textOf(T(page, 'summary'))).not.toMatch(/saved copy/i);
  await context.setOffline(false);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ one person
test('STORY-028 switching the Home person: the button shows the new name at once, the loading line comes back and not one card of the previous person remains while the new read is held; the canary appears only for its person', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['other'] });
  const gate = await holdChartReads(page, { passFirst: 1 });
  await open(page, 'owner');
  await expect(T(page, 'summary-card-K')).toBeVisible();
  await openSheet(page);
  await page.getByTestId(`whose-row-${w.people.other}`).click();
  await expect(T(page, 'whose-name')).toContainText(NAMES.other);
  await expect(T(page, 'home-results-loading')).toBeVisible(); // STORY-120 AC6: the one line of Home
  await expect(T(page, 'summary-loading'), 'one loading line, not two').toBeHidden();
  await expect(T(page, 'summary'), 'the results stay out of sight while the new read is held').toBeHidden();
  expect(await cardIds(page), 'no card of the previous person while the new read is held').toEqual([]);
  expect(await textOf(T(page, 'summary'))).not.toContain('Potassium');
  gate.release();
  await expectSummaryState(page, 'content');
  await expect(T(page, `summary-value-${CANARY.marker}`)).toHaveText(grouped(CANARY.text));
  await expect(T(page, 'summary-card-K')).toHaveCount(0);
  await openSheet(page); await pickPerson(page, w.main, fam().owner.name);
  await expectSummaryState(page, 'content');
  await expect(T(page, `summary-card-${CANARY.marker}`)).toHaveCount(0);
});

test('STORY-028 nothing of a person is drawn before the Home person is known: no card is on the page until the button or the title shows and the first read has finished', async ({ page }) => {
  w = await seedSummaryWorld(db());
  const gate = await holdChartReads(page);
  await beginSignIn(page, 'owner');
  await expect(page.getByTestId('home-title')).toBeVisible({ timeout: 45_000 });
  await expect(T(page, 'home-results-loading')).toBeVisible(); // STORY-120 AC6: the one line of Home
  await expect(T(page, 'summary-loading'), 'one loading line, not two').toBeHidden();
  await expect(T(page, 'summary')).toBeHidden();
  expect(await cardIds(page)).toEqual([]);
  gate.release();
  await expectSummaryState(page, 'content');
});

for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
  test(`STORY-028 no permission difference: the ${role} sees the same cards for the same person (web)`, async ({ page }) => {
    w = await seedSummaryWorld(db());
    await open(page, role, role === 'owner' ? undefined : mainPerson());
    const g = homeGroups(oracle('main')); // every test that is High or Low, then every one in range (STORY-133)
    expect(await cardIds(page, 'summary-out')).toEqual(g.out.map((r) => r.card.code));
    expect((await cardIds(page, 'summary-latest')).sort()).toEqual(g.inRange.map((r) => r.card.code).sort());
    await expect(T(page, 'summary-waiting-check')).toHaveCount(0);
    if (role === 'owner' || role === 'caregiver') {
      await expect(T(page, 'review-card-count')).toHaveText('1 value to check');
      await expect(T(page, 'summary-waiting-more')).toHaveCount(0);
    } else {
      await expect(T(page, 'summary-waiting-more')).toHaveText('1 more to check');
      await expect(T(page, 'review-card')).toHaveCount(0);
    }
  });
}

test('STORY-028 AC-7 when neither the results nor the count can be read, Home says it once, and "Try again" brings both (web)', async ({ page }) => {
  w = await seedSummaryWorld(db());
  // the summary and the card send the same request: fail it for both, then let the summary alone read again
  let fail = true;
  await page.route('**/rest/v1/rpc/trends_counts', (route) => (fail && route.request().method() === 'POST' ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }) : route.fallback()));
  await beginSignIn(page, 'owner');
  await expect(T(page, 'home-title')).toBeVisible();
  await expectSummaryState(page, 'error');
  await expect(T(page, 'review-card-error')).toHaveCount(0);
  fail = false;
  await T(page, 'summary-retry').click();
  await expectSummaryState(page, 'content');
  await expect(T(page, 'review-card-check')).toHaveText('1 value to check');
  await expect(T(page, 'summary-waiting-more'), 'the number is said once').toHaveCount(0);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ caps and Show all
test('STORY-028 over the caps: five out-of-range and six latest cards show with "Show all 7 out of range" and "Show all 8"; pressing Show all adds the rest in place, removes the button, moves focus to the first added card, and changes no address', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  const s = oracle('many');
  expect(s.outAll.length).toBe(7);
  expect(s.latestAll.length).toBe(8);
  expect(await cardIds(page, 'summary-out')).toEqual(s.out.map((c) => c.code));
  expect(await cardIds(page, 'summary-latest')).toEqual(s.latest.map((c) => c.code));
  await expect(T(page, 'summary-out-more')).toHaveText('Show all 7'); await expect(T(page, 'summary-out-more')).toHaveAccessibleName('Show all 7 out of range');
  await expect(T(page, 'summary-latest-more')).toHaveText('Show all 8');
  const url = page.url();
  await T(page, 'summary-out-more').click();
  await expect(T(page, 'summary-out-more')).toHaveCount(0);
  expect(await cardIds(page, 'summary-out')).toEqual(s.outAll.map((c) => c.code));
  const firstAdded = s.outAll[s.out.length]!.code;
  if (TRENDS_BUILT) await expect(T(page, `summary-card-${firstAdded}`)).toBeFocused();
  else await expect(T(page, `summary-card-${firstAdded}`)).toBeVisible();
  expect(page.url()).toBe(url);
  await T(page, 'summary-latest-more').click();
  await expect(T(page, 'summary-latest-more')).toHaveCount(0);
  expect(await cardIds(page, 'summary-latest')).toEqual(s.latestAll.map((c) => c.code));
});

test('STORY-028 within the caps there is no Show all button (the owner\'s seed has few cards)', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  await expect(T(page, 'summary-out-more')).toHaveCount(0);
  await expect(T(page, 'summary-latest-more')).toHaveCount(0);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ the card opens the trend (S5-B7)
test('STORY-028 pressing a card opens that test\'s trend (TR-2) for this person; Back returns to Home with focus on the same card; the card has its own "See on report"', async ({ page }) => {
  test.skip(!TRENDS_BUILT, 'S5-B7 (Trends) is not in this tree: the card is plain text, not a dead link (contract question 6). Re-run after S5-B7 merges; tracked in the S5-B8 PR.');
  w = await seedSummaryWorld(db(), { with: ['change'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.change!, name: NAMES.change });
  await expect(T(page, 'summary-see-LDL_C')).toHaveText('See on report');
  await T(page, 'summary-card-LDL_C').click();
  await expect(T(page, 'trend-chart-1')).toBeVisible();
  await expect(T(page, 'trend-title')).toHaveText(nameOf('LDL_C'));
  await expect(T(page, 'trend-person')).toHaveText(`For ${NAMES.change}`);
  await T(page, 'trend-back').click();
  await expectSummaryState(page, 'content');
  await expect(T(page, 'summary-card-LDL_C')).toBeFocused();
});
test('STORY-028 without Trends the cards are plain text: no link, no button, no dead href (until S5-B7 is merged)', async ({ page }) => {
  test.skip(TRENDS_BUILT, 'S5-B7 is in this tree: the cards are links and the previous test covers them.');
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  await expect(T(page, 'summary-card-LDL_C')).toBeVisible();
  expect(await T(page, 'summary-card-LDL_C').evaluate((e) => e.tagName.toLowerCase() === 'a' || e.tagName.toLowerCase() === 'button' || e.hasAttribute('href'))).toBe(false);
  await expect(page.getByText(/see on report/i)).toHaveCount(0);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ AC-6: 200 percent zoom and contrast
// 200 percent browser zoom halves the CSS width of the window: a 1280, 768 and 640 wide window gives 640, 384 and 320 css px (320 is the WCAG 1.4.10 reflow width, so 360 is checked at 320, not 180).
const ZOOMED = [{ name: '1280 at 200%', width: 640, height: 370 }, { name: '768 at 200%', width: 384, height: 512 }, { name: '360 at 200%', width: 320, height: 400 }] as const;
for (const z of ZOOMED) {
  test(`STORY-028 AC-6 at 200 percent zoom (${z.name}, ${z.width} css px) every value is visible, nothing scrolls sideways, no text is cut with an ellipsis, and the grid is one column`, async ({ page }) => {
    w = await seedSummaryWorld(db());
    await page.setViewportSize({ width: z.width, height: z.height });
    await open(page, 'owner');
    const s = oracle('main');
    for (const c of cardsOf(s)) {
      const v = T(page, `summary-value-${c.code}`);
      await v.scrollIntoViewIfNeeded();
      await expect(v).toBeVisible();
      await expect(v).toBeInViewport();
      await expect(v).toHaveText(c.valueText);
      const box = (await v.boundingBox())!;
      expect(box.x, `${c.code} starts inside the window`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${c.code} ends inside the window`).toBeLessThanOrEqual(z.width + 1);
    }
    const m = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
    expect(m.scrollW, 'horizontal scrolling').toBeLessThanOrEqual(m.clientW);
    const cut = await T(page, 'summary').evaluate((root) => [...root.querySelectorAll('*')].filter((e) => { if (e.closest('.visually-hidden')) return false; /* read, not seen */ const cs = getComputedStyle(e); return cs.textOverflow === 'ellipsis' || (cs.whiteSpace === 'nowrap' && e.scrollWidth > e.clientWidth + 1); }).length);
    expect(cut, 'text cut with an ellipsis or a no-wrap overflow').toBe(0);
    const lefts = await T(page, 'summary-out').locator('[data-testid^="summary-card-"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(lefts).size, 'one column at 200 percent').toBe(1);
  });
}

for (const look of ['standard', 'calm'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`STORY-028 AC-6 axe has no violation and no contrast violation on the summary at 360, 768 and 1280, ${look} look, ${scheme} theme (Chromium only)`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'the width, look and theme matrix runs in Chromium only, as the slice 3 matrix does');
      w = await seedSummaryWorld(db(), { with: ['many'] });
      if (look === 'calm') await db().exec(chooseLookSql(fam().owner.userId, 'calm'));
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
      for (const width of [1280, 768, 360]) {
        await resize(page, { width, height: 900 });
        await expectSummaryAxeClean(page, `${look} ${scheme} ${width}`);
      }
      if (look === 'calm') { await T(page, 'summary-out-more').click(); await expectSummaryAxeClean(page, `${look} ${scheme} expanded`); } // Standard shows every row (STORY-133)
    });
  }
}

test('STORY-028 AC-6 layout: 360 one column, 768 two columns of cards, 1280 three columns of small rows (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'layout geometry runs in Chromium only');
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  const lefts = async () => T(page, 'summary-latest').locator('[data-testid^="summary-card-"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  await page.setViewportSize({ width: 360, height: 900 });
  await expect.poll(async () => new Set(await lefts()).size, 'the page has answered the new width').toBe(1);
  expect(new Set(await lefts()).size).toBe(1);
  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(async () => new Set(await lefts()).size, 'the page has answered the new width').toBe(2);
  expect(new Set(await lefts()).size).toBe(2);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => new Set(await lefts()).size, 'the page has answered the new width').toBe(3);
  expect(new Set(await lefts()).size).toBe(3);
  const main = await T(page, 'summary-out').boundingBox();
  expect(main!.width, 'the summary does not fill the window at 1280 (regions 5 to 7 sit beside it)').toBeLessThan(1280 * 0.8);
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ Calm, keyboard, targets, forced colours
test('STORY-028 STORY-133 Standard Home sizes: the value of a row and the large value of the chosen one are in the sizes of the look (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'sizes are read from computed style in Chromium only');
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  const of = (id: string) => T(page, id).evaluate((e) => ({ size: getComputedStyle(e).fontSize, weight: getComputedStyle(e).fontWeight }));
  expect(await of('summary-value-K')).toEqual({ size: '24px', weight: '400' });
  expect(await of('summary-panel-value')).toEqual({ size: '56px', weight: '400' });
});
test('STORY-028 Calm Home: the same sections and ids, the Calm value size (44), Show all at least 64 tall, a card at least 96 tall (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'sizes are read from computed style in Chromium only');
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await db().exec(chooseLookSql(fam().owner.userId, 'calm'));
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  const first = (await cardIds(page, 'summary-out'))[0]!;
  expect(await T(page, `summary-value-${first}`).evaluate((e) => getComputedStyle(e).fontSize)).toBe(`${tokenSize.calm.value.size}px`);
  expect((await T(page, 'summary-out-more').boundingBox())!.height).toBeGreaterThanOrEqual(64);
  expect((await T(page, 'summary-latest-more').boundingBox())!.height).toBeGreaterThanOrEqual(64);
  expect((await T(page, `summary-card-${first}`).boundingBox())!.height).toBeGreaterThanOrEqual(96);
  expect(await cardIds(page, 'summary-out')).toEqual(oracle('many').out.map((c) => c.code));
  await expect(T(page, 'summary-out-title')).toHaveText('Out of range');
});
test('STORY-028 STORY-133 Standard Home targets: a row at least 44 tall for a mouse and 48 on a phone (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'targets are read by bounding box in Chromium only');
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  for (const width of [1280, 360]) {
    await resize(page, { width, height: 900 });
    for (const id of await cardIds(page, 'summary-out')) expect((await T(page, `summary-card-${id}`).boundingBox())!.height, `${id} ${width}`).toBeGreaterThanOrEqual(width === 360 ? 48 : 44);
  }
});

test('STORY-028 keyboard: Tab reaches each card and its "See on report" exactly once, then Show all, in page order; headings are not Tab stops', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  const s = oracle('many');
  const want = [...s.out.flatMap((c) => [...(TRENDS_BUILT ? [`summary-card-${c.code}`] : []), `summary-see-${c.code}`]), 'summary-out-more', ...s.latest.flatMap((c) => [...(TRENDS_BUILT ? [`summary-card-${c.code}`] : []), `summary-see-${c.code}`]), 'summary-latest-more'];
  await tabTo(page, want[0]!);
  const stops: string[] = [];
  for (let i = 0; i < want.length; i++) {
    stops.push(await page.evaluate(() => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') ?? ''));
    await page.keyboard.press('Tab');
  }
  expect(stops).toEqual(want);
  const headingStops = await page.evaluate(() => [...document.querySelectorAll('[data-testid="summary-out-title"], [data-testid="summary-latest-title"]')].filter((e) => (e as HTMLElement).tabIndex >= 0).length);
  expect(headingStops).toBe(0);
});

test('STORY-028 forced colours: the status icon and word stay visible on every card (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'forced-colors emulation is Chromium only');
  w = await seedSummaryWorld(db());
  await page.emulateMedia({ forcedColors: 'active' });
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner');
  for (const c of cardsOf(oracle('main'))) {
    await expect(T(page, `summary-status-${c.code}-word`)).toBeVisible();
    await expect(page.locator(`[data-testid^="summary-status-${c.code}-icon-"]`)).toBeVisible();
  }
});

// ------------------------------------------------------------------------------------------------------------------------------------------------ privacy
test('STORY-028 privacy: every request that holds values is POST rpc/chart_values; no address holds a profile id or a marker code; the browser stores nothing of the person; nothing is logged', async ({ page }) => {
  w = await seedSummaryWorld(db(), { with: ['other'] });
  const api = watchApi(page);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  const violations: string[] = [];
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => { (window as unknown as { __csp: string[] }).__csp = [...((window as unknown as { __csp?: string[] }).__csp ?? []), e.violatedDirective]; }));
  await open(page, 'owner');
  await openSheet(page); await pickPerson(page, w.people.other!, NAMES.other);
  await expectSummaryState(page, 'content');
  const reqs = api.requests();
  const ids = [w.main, ...Object.values(w.people)];
  const codes = [...SUMMARY_CONFIG.keyMarkers, ...nonKey().filter((c) => c.length > 2), CANARY.marker];
  for (const r of reqs) {
    if (ids.some((id) => r.url.includes(id!))) violations.push(`profile id in address: ${r.method} ${r.url.split('?')[0]}`);
    if (codes.some((c) => new RegExp(`(^|[^A-Za-z_])${c}([^A-Za-z_]|$)`).test(r.url))) violations.push(`marker code in address: ${r.method} ${r.url.split('?')[0]}`);
    if (r.url.includes('/rest/v1/lab_values')) violations.push(`lab_values read: ${r.method} ${r.url.split('?')[0]}`);
  }
  expect(violations).toEqual([]);
  expect(reqs.filter((r) => r.url.includes('/rpc/chart_values')).every((r) => r.method === 'POST')).toBe(true);
  expect(reqs.filter((r) => r.url.includes('/rpc/chart_values')).length).toBeGreaterThanOrEqual(2);
  const state = await browserState(page);
  expect(state.blob.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '').replace(/20[2-9]\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, '').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '').replace(/expires_at\\*"?:\d{10}/g, '')).not.toContain(CANARY.text); // without ids, times and tokens, which are random
  expect(state.blob).not.toContain(CANARY.marker);
  expect(state.blob.toLowerCase()).not.toContain('potassium');
  expect(logs.filter((l) => l.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '').replace(/20[2-9]\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, '').includes(CANARY.text) || l.includes(CANARY.marker) || /potassium|vitamin d/i.test(l))).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])).toEqual([]);
});

test('STORY-028 the config the page uses is the repo\'s: the key list on the page is a subset of summary-config.json in that order (no second list in the bundle)', async ({ page }) => {
  w = await seedSummaryWorld(db());
  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm
  await open(page, 'owner');
  const onPage = await cardIds(page, 'summary-latest');
  const cfg = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/core/src/insights/summary-config.json'), 'utf8')) as { keyMarkers: string[] }).keyMarkers;
  expect(onPage.length).toBeGreaterThan(0);
  expect(onPage).toEqual(cfg.filter((k) => onPage.includes(k)));
  expect(Object.keys(DATA)).toContain('main');
});
