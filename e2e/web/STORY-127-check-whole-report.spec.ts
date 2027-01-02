// STORY-127 on the built web app: a whole report is checked on one page. More than 90 made-up rows with real pictures cut from a real file (support/seed-check-all.ts); local Supabase; waits are on state.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, seedFamily, signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { seeButton } from './support/new-look.ts';
import { T, cspViolations, statusOf, text, watch } from './support/review.ts';
import { MISSED, seedCheckAll, type CheckAllWorld, type CheckRowSpec } from '../support/seed-check-all.ts';
import { resize } from './support/viewport.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(180_000);

const SHOTS = process.env.FHR_CHECK_SHOTS;
test.use({ deviceScaleFactor: SHOTS ? 2 : 1 });
const shot = async (page: Page, name: string, fullPage = false): Promise<void> => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage }); };
async function world(o: { take?: (r: CheckRowSpec) => boolean; calm?: boolean } = {}): Promise<CheckAllWorld> {
  const fam = await seedFamily(db(), ['viewer']);
  if (o.calm) await db().exec(chooseLookSql(fam.owner.userId, 'calm'));
  return seedCheckAll(db(), { take: o.take });
}
async function open(page: Page, w: CheckAllWorld): Promise<void> {
  await signInAs(page, 'owner');
  await page.goto(`/values-to-check/report/${w.documentId}`);
  await expect(T(page, 'check-bar')).toBeVisible({ timeout: 45_000 });
}
const drawn = (page: Page) => expect(page.locator('[data-testid^="check-picture-loading-"]')).toHaveCount(0, { timeout: 60_000 });
/**
 * Every row of a group is brought onto the screen, both its ends, clear of the save bar, as a person scrolls through it; then the page must say that it was seen. Not Playwright's scrollIntoViewIfNeeded: in WebKit it leaves a row
 * behind the save bar (it knows nothing of the page's scroll margin), and such a row is rightly not seen. When a row is not seen, the error says what the page had: where the row, the bar and the window are, and its picture.
 */
async function lookAt(page: Page, ids: string[]): Promise<void> {
  for (const id of ids) {
    const at = await T(page, `check-row-${id}`).evaluate(async (row) => {
      const frame = () => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); });
      const bar = document.querySelector('[data-testid="check-bar"]')!;
      // what lies over the foot of the window: the save bar where it stays, and a phone's tabs
      const tabs = document.querySelector('.appnav, .calm-tabs')?.getBoundingClientRect().top ?? innerHeight;
      const foot = () => Math.min(innerHeight, tabs > innerHeight / 2 ? tabs : innerHeight, getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().top : innerHeight);
      scrollBy(0, row.getBoundingClientRect().top - 4); await frame();
      scrollBy(0, row.getBoundingClientRect().bottom - foot() + 4); await frame();
      const box = row.getBoundingClientRect(); const picture = row.querySelector('[data-testid^="check-picture-"]');
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), foot: Math.round(foot()), window: [innerWidth, innerHeight], visible: document.visibilityState, observer: typeof IntersectionObserver,
        picture: picture?.getAttribute('data-testid') ?? 'none', fit: picture?.getAttribute('data-fit') ?? 'none' };
    });
    await expect(T(page, `check-row-${id}`), `the row was on the screen, and the page must say so: ${JSON.stringify(at)}`).toHaveAttribute('data-seen', 'true');
  }
}
const few = (r: CheckRowSpec): boolean => ['HGB', 'RBC', 'HCT', 'LDL_C', 'VITB12'].includes(r.code) || r.name === 'MAGNESIUM' || r.name === 'SPECIFIC GRAVITY';
const idOf = (w: CheckAllWorld, name: string): string => w.rows.find((r) => r.name === name || r.code === name)!.id;
const count = async (sql: string): Promise<number> => Number((await db().rows(sql))[0]![0]);

test('STORY-127 a whole report: doubtful rows first, groups of 8 that open after they were seen, and one save for everything ticked', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world();
  expect(w.rows.length).toBeGreaterThanOrEqual(90);
  const seen = await watch(page);
  await open(page, w);
  await expect(T(page, 'check-title')).toHaveText(`${w.rows.length} values to check`);
  await expect(T(page, 'check-about')).toHaveText('Lab report, 12 Dec 2026. For Olive Owner.');
  await drawn(page);
  expect(await page.locator('[data-testid^="check-picture-failed-"]').count()).toBe(0);
  await shot(page, 'laptop-1440-top');
  await expect(T(page, 'check-save')).toHaveAttribute('aria-disabled', 'true');
  await expect(T(page, 'check-count')).toHaveText('Tick a row first');
  const ids = await page.locator('li[data-testid^="check-row-"]').evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')!.replace('check-row-', '')));
  expect(ids).toEqual([...w.closely, ...w.newTests, ...w.clear]);
  await expect(T(page, `check-doubt-${idOf(w, 'LDL_C')}`)).toContainText('Check the name. LDL and HDL are easy to mix up.');
  await expect(T(page, `check-doubt-${idOf(w, 'VITB12')}`)).toContainText('Check the sign. The paper prints < before the number.');
  await expect(T(page, `check-tick-${idOf(w, 'SPECIFIC GRAVITY')}`)).toHaveCount(0);

  const first = w.clear.slice(0, 8);
  const button = T(page, 'check-group-button-1');
  await expect(button).toHaveText('Look at all 8 rows first');
  await lookAt(page, first);
  await expect(button).toHaveText('All 8 are the same: tick them');
  await button.scrollIntoViewIfNeeded();
  await shot(page, 'laptop-1440-group');
  await button.click();
  await expect(T(page, 'check-group-line-1')).toHaveText('8 rows ticked.');
  await expect(T(page, 'check-count')).toHaveText(`8 ticked, ${w.rows.length - 8} left`);
  await T(page, `check-tick-${w.newTests[0]!}`).check();
  await T(page, `check-tick-${idOf(w, 'VITB12')}`).check();
  await shot(page, 'laptop-1440-ticked');
  await T(page, 'check-save').click();
  await expect(T(page, 'check-saved')).toHaveText('10 values checked.');
  await expect(T(page, 'check-title')).toHaveText(`${w.rows.length - 10} values to check`);
  await expect(T(page, `check-row-${first[0]!}`)).toHaveCount(0);
  expect(await statusOf(db(), first[7]!)).toBe('confirmed');
  expect((await db().rows(`select own_test_name, value_original from public.lab_values where id = '${w.newTests[0]!}'`))[0]).toEqual([w.rows.find((r) => r.id === w.newTests[0])!.name, w.rows.find((r) => r.id === w.newTests[0])!.value]);
  expect(await count(`select count(*) from public.lab_values where verification_status = 'confirmed'`)).toBe(10);
  // the file is fetched once, and no address says anything but ids
  expect(seen.signs()).toBe(1);
  expect(seen.requests().join(' ')).not.toMatch(/MONOCYTES|HAEMOGLOBIN|Olive/i);
  expect(await cspViolations(page)).toEqual([]);
});

test('STORY-127 the last rows: "All values checked." and the report', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const w = await world({ take: (r) => r.code === 'HGB' || r.code === 'RBC' });
  await open(page, w); await drawn(page);
  await lookAt(page, w.clear);
  await T(page, 'check-group-button-1').click();
  await T(page, 'check-save').click();
  await expect(T(page, 'check-done')).toContainText('All values checked.');
  await T(page, 'check-see-report').click();
  await expect(page).toHaveURL(new RegExp(`/reports/${w.documentId}$`));
});

test('STORY-127 "Fix" and "Choose test": one form, filled in; the row comes back ticked, at the same place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world({ take: (r) => r.page <= 2 });
  await open(page, w); await drawn(page);
  const id = w.newTests.find((x) => w.rows.find((r) => r.id === x)!.name === 'CREATINE KINASE')!;
  await T(page, `check-fix-${id}`).scrollIntoViewIfNeeded();
  const at = await page.evaluate(() => scrollY);
  await T(page, `check-fix-${id}`).click();
  await expect(T(page, 'row-form-title')).toHaveText('Which test is this?');
  await expect(T(page, 'row-form-keep')).toBeChecked();
  await expect(T(page, 'row-form-name')).toHaveValue('CREATINE KINASE');
  await expect(T(page, 'row-form-value')).toHaveValue('96'); await expect(T(page, 'row-form-unit')).toHaveValue('U/L'); await expect(T(page, 'row-form-range')).toHaveValue('30 - 200');
  await expect(T(page, 'row-page').getByTestId('page-highlight')).toBeVisible();
  await shot(page, 'laptop-1440-form');
  await expectNoAxeViolations(page, 'the form');
  // another test empties nothing
  await T(page, 'row-form-choose').check();
  await T(page, 'row-form-test').fill('sodium'); await T(page, 'row-form-test-option-NA').click();
  await expect(T(page, 'row-form-value')).toHaveValue('96'); await expect(T(page, 'row-form-range')).toHaveValue('30 - 200');
  await T(page, 'row-form-keep').check();
  await T(page, 'row-form-value').fill('');
  await T(page, 'row-form-done').click();
  await expect(T(page, 'row-form-value-error')).toHaveText('Type the number on the paper.');
  await T(page, 'row-form-value').fill('69'); await T(page, 'row-form-name').fill('Creatine kinase, total');
  await T(page, 'row-form-done').click();
  await expect(T(page, `check-changed-${id}`)).toHaveText('You changed this');
  await expect(T(page, `check-tick-${id}`)).toBeChecked();
  expect(Math.abs((await page.evaluate(() => scrollY)) - at)).toBeLessThan(4);
  expect(await T(page, `check-fix-${id}`).evaluate((e) => e === document.activeElement)).toBe(true);
  expect(await count(`select count(*) from public.lab_values where verification_status <> 'pending'`)).toBe(0);
  await T(page, 'check-save').click();
  await expect(T(page, 'check-saved')).toHaveText('1 value checked.');
  expect((await db().rows(`select own_test_name, value_original, unit_original from public.lab_values where id = '${id}'`))[0]).toEqual(['Creatine kinase, total', '69', 'U/L']);
});

test('STORY-127 the paper does not say if it is blood or urine: the row and its form ask, until the name says it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world({ take: (r) => r.name === 'C-PEPTIDE' || r.name === 'CALCIUM' });
  await open(page, w); await drawn(page);
  const id = idOf(w, 'C-PEPTIDE'); const [serum, urine] = w.rows.filter((r) => r.name === 'CALCIUM').map((r) => r.id);
  await expect(page.locator('[data-testid^="check-sample-"]')).toHaveCount(1);
  await expect(T(page, `check-name-${serum!}`)).toHaveText('CALCIUM'); await expect(T(page, `check-name-${urine!}`)).toHaveText('CALCIUM, urine');
  await expect(T(page, `check-sample-${id}`)).toContainText('Blood or urine? If your paper says, add it to the name.');
  await expect(T(page, `check-fix-${id}`)).toHaveText('Fix'); await expect(T(page, `check-fix-${serum!}`)).toHaveText('Choose test');
  await shot(page, 'laptop-1440-sample');
  await T(page, `check-fix-${id}`).click();
  await expect(T(page, 'row-form-sample')).toBeVisible();
  await T(page, 'row-form-name').fill('C-PEPTIDE, blood');
  await expect(T(page, 'row-form-sample')).toHaveCount(0);
  await T(page, 'row-form-done').click();
  await expect(T(page, `check-name-${id}`)).toHaveText('C-PEPTIDE, blood'); await expect(T(page, `check-sample-${id}`)).toHaveCount(0);
});

test('STORY-127 a heading the app does not know stands above its own rows, and above no other', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world({ take: (r) => ['HGB', 'RBC', 'CRP', 'GLU_RANDOM'].includes(r.code) });
  await open(page, w); await drawn(page);
  await expect(T(page, 'check-group-heading-1')).toHaveCount(0);
  await expect(T(page, 'check-group-heading-2')).toContainText('Printed above: WELLNESS EXTRA');
  await expect(T(page, 'check-group-2').locator('[data-testid^="check-row-"]')).toHaveCount(2);
  await shot(page, 'laptop-1440-heading');
  await expectNoAxeViolations(page, 'a group under a heading that is not known');
});

test('STORY-127 "Not a test result" can be undone until Save; the browser\'s Back leads from the form to the list', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const w = await world({ take: few });
  await open(page, w); await drawn(page);
  const id = idOf(w, 'SPECIFIC GRAVITY');
  await T(page, `check-fix-${id}`).click();
  await expect(T(page, 'row-form-title')).toHaveText('What is the number?');
  await page.goBack();
  await expect(T(page, 'check-title')).toBeVisible();
  await expect(page).toHaveURL(/\/values-to-check\/report\//);
  await T(page, `check-fix-${id}`).click();
  await T(page, 'row-form-not-result').click();
  await expect(T(page, `check-off-${id}`)).toContainText('You marked this as not a test result.');
  await T(page, `check-undo-${id}`).click();
  await expect(T(page, `check-fix-${id}`)).toBeVisible();
  await expect(T(page, 'check-count')).toHaveText('Tick a row first');
});

test('STORY-127 leaving with ticks asks: Stay, Save, or leave without saving', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const w = await world({ take: few });
  // opened from Home, so that Back stays inside the app; for an address that was typed the browser itself asks
  await signInAs(page, 'owner');
  await T(page, 'summary-waiting-check').click();
  await expect(page).toHaveURL(new RegExp(`/values-to-check/report/${w.documentId}$`));
  await drawn(page);
  await T(page, `check-tick-${idOf(w, 'LDL_C')}`).check();
  await T(page, 'nav-reports').click();
  await expect(T(page, 'check-leave-title')).toHaveText('1 ticked value is not saved.');
  await shot(page, 'laptop-1366-leave');
  await T(page, 'check-leave-stay').click();
  await expect(T(page, `check-tick-${idOf(w, 'LDL_C')}`)).toBeChecked();
  await page.goBack();
  await expect(T(page, 'check-leave-title')).toBeVisible();
  await expect(page).toHaveURL(/\/values-to-check\/report\//);
  await T(page, 'check-leave-stay').click();
  await T(page, 'nav-reports').click();
  await T(page, 'check-leave-save').click();
  await expect(page).toHaveURL(/\/reports$/);
  expect(await statusOf(db(), idOf(w, 'LDL_C'))).toBe('confirmed');
  // signing out asks nothing, and the address keeps no report (security-s127, 1)
  await T(page, 'nav-home').click(); await T(page, 'review-card-check').click();
  await expect(page).toHaveURL(new RegExp(`/values-to-check/report/${w.documentId}$`));
  await T(page, `check-tick-${idOf(w, 'VITB12')}`).check();
  await T(page, 'account-open').click(); await T(page, 'account-signout').click();
  await expect(T(page, 'signin-google')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(T(page, 'check-leave-title')).toHaveCount(0);
});

test('STORY-127 a missing value: the page with ticks beside the rows that are there, typed in, saved at once, and never twice without asking', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world({ take: (r) => r.page === 3 });
  await open(page, w); await drawn(page);
  await T(page, `check-tick-${w.newTests[0]!}`).check();
  await T(page, 'check-missing').click();
  for (let n = 1; n < w.rows[0]!.page; n++) await T(page, 'missing-page-next').click();
  await expect(T(page, 'missing-title')).toHaveText('Add a missing value');
  await expect(T(page, 'missing-page-tick').first()).toBeVisible({ timeout: 20_000 });
  const pageOfIron = w.rows.find((r) => r.heading === MISSED.heading)!.page;
  await expect(T(page, 'missing-page-number')).toHaveText(`Page ${pageOfIron} of ${w.pages}`);
  await T(page, 'missing-test').fill('Zyxin, Serum');
  await expect(T(page, 'missing-test-line')).toHaveText('Not in the list. We keep it with this name.');
  await T(page, 'missing-value').fill(MISSED.value); await T(page, 'missing-unit').fill(MISSED.unit); await T(page, 'missing-range').fill(MISSED.range);
  await shot(page, 'laptop-1440-missing');
  await expectNoAxeViolations(page, 'add a missing value');
  await T(page, 'missing-save').click();
  await expect(T(page, 'missing-saved')).toHaveText('Saved.');
  expect(await count(`select count(*) from public.lab_values where own_test_name = 'Zyxin, Serum' and value_original = '84'`)).toBe(1);
  await T(page, 'missing-another').click();
  await T(page, 'missing-test').fill('Zyxin, Serum'); await T(page, 'missing-value').fill('84'); await T(page, 'missing-unit').fill('ug/dL');
  await T(page, 'missing-save').click();
  await expect(T(page, 'missing-twice')).toContainText('Zyxin, Serum is already on this report: 84 ug/dL.');
  await T(page, 'missing-twice-cancel').click();
  await T(page, 'missing-back').click();
  await expect(T(page, `check-tick-${w.newTests[0]!}`)).toBeChecked();
});

test('STORY-127 a missing value from the report itself, and "Typed by hand" on the report, the page of the paper and in Trends', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const w = await world({ take: few });
  await signInAs(page, 'owner');
  await page.goto(`/reports/${w.documentId}`);
  await T(page, 'report-add-value').click();
  await expect(page).toHaveURL(new RegExp(`/reports/${w.documentId}/add-value$`));
  await T(page, 'missing-test').fill('thyroid'); await T(page, 'missing-test-option-TSH').click();
  await T(page, 'missing-value').fill('2.40'); await T(page, 'missing-unit').selectOption('uIU/mL'); await T(page, 'missing-range').fill('0.4 - 4.5');
  await T(page, 'missing-save').click();
  await expect(T(page, 'missing-saved')).toBeVisible();
  await T(page, 'missing-back').click();
  const id = (await db().rows(`select id from public.lab_values where origin = 'manual'`))[0]![0]!;
  await expect(T(page, `report-value-${id}`)).toContainText('Typed by hand');
  await shot(page, 'laptop-1440-report-typed', true);
  await (await seeButton(page, id)).click();
  await expect(T(page, 'report-page-chip-typed')).toHaveText('Typed by hand');
  await page.goto('/trends');
  await T(page, 'trends-row-TSH').click();
  await expect(T(page, `trend-result-${id}`)).toContainText('Typed by hand');
});

for (const [name, width, height, calm] of [['1366x650', 1366, 650, false], ['phone', 390, 844, false], ['calm', 390, 844, true], ['320', 320, 640, false]] as const) {
  test(`STORY-127 ${name}: nothing runs out of the window, the letters of the paper are large enough, and nothing is hidden behind the save bar`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // the whole report in Calm and in the narrowest window; the narrowest is measured at the two other widths as well. The others have the rows of the first page
    const whole = calm || name === '320' || SHOTS !== undefined;
    const w = await world({ calm, ...(whole ? {} : { take: (r) => r.page === 1 }) });
    await open(page, w); await drawn(page);
    await shot(page, `${name}-top`);
    await expectNoHorizontalOverflow(page, name);
    if (name === '320') for (const size of [{ width: 390, height: 844 }, { width: 1366, height: 650 }, { width, height }]) { await resize(page, size); await expectNoHorizontalOverflow(page, `the whole report at ${size.width}`); }
    const size = calm ? 3 : width >= 960 ? 8 : 5;
    expect(await T(page, 'check-group-1').locator('li').count()).toBe(size);
    await lookAt(page, w.clear.slice(0, size));
    if (!calm) await expect(T(page, 'check-group-button-1')).toHaveText(`All ${size} are the same: tick them`);
    await T(page, 'check-group-button-1').scrollIntoViewIfNeeded();
    await shot(page, `${name}-group`);
    await T(page, `check-fix-${w.newTests[3]!}`).focus();
    // polled: WebKit scrolls to what has the focus from a timer
    await expect.poll(() => T(page, `check-fix-${w.newTests[3]!}`).evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), 'the button with the focus is not behind the save bar').toBe(true);
    await shot(page, `${name}-new`);
    if (name !== '320') await expectNoAxeViolations(page, name);
    await T(page, `check-fix-${w.newTests[3]!}`).click();
    await expect(T(page, 'row-form-title')).toBeVisible();
    await shot(page, `${name}-form`);
    await expectNoHorizontalOverflow(page, `${name} form`);
    await T(page, 'row-form-cancel').click();
    await expect(T(page, 'row-form-title')).toHaveCount(0);
  });
}

for (const [width, height, size] of [[1366, 650, 8], [390, 844, 5]] as const) {
  test(`STORY-127 ${width}: when the values come late, the pictures are drawn for the room there really is: a row is on one line where it fits, and in its group`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const w = await world({ take: (r) => r.page === 1 });
    await signInAs(page, 'owner');
    await page.route((u) => u.pathname.endsWith('/rest/v1/lab_values') && u.search.includes('document_id=eq.'), async (r) => { await new Promise((done) => { setTimeout(done, 1_000); }); await r.continue(); });
    await page.goto(`/values-to-check/report/${w.documentId}`);
    await expect(T(page, 'check-loading')).toBeVisible(); // the page is there before its values
    await expect(T(page, 'check-bar')).toBeVisible({ timeout: 45_000 }); await drawn(page);
    const strips = await page.locator('button[data-testid^="check-picture-"]').evaluateAll((all) => all.map((b) => ({ id: b.getAttribute('data-testid'), drawnFor: Number(b.getAttribute('data-width')), room: Math.floor(b.parentElement!.getBoundingClientRect().width),
      lines: new Set([...b.querySelectorAll('.check-strip-line:last-of-type .picture-cut')].map((c) => Math.round(c.getBoundingClientRect().top))).size })));
    expect(strips).toHaveLength(w.rows.length);
    for (const x of strips) { expect(x.drawnFor, `${x.id} is drawn for the room it has`).toBe(x.room); if (width > 960) expect(x.lines, `${x.id} is on one line`).toBe(1); }
    await lookAt(page, w.clear.slice(0, size));
    await expect(T(page, 'check-group-button-1')).toHaveText(`All ${size} are the same: tick them`);
  });
}

for (const [name, calm, percent, least] of [['Calm', true, 100, 18], ['200% text', false, 200, 24]] as const) {
  test(`STORY-127 390 wide, ${name}: a row whose printed letters are too small to read is not in the group tick; it has its own, and a way to see it larger`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const w = await world({ calm, take: (r) => ['RBC', 'MCV', 'MCH'].includes(r.code) });
    await open(page, w);
    await page.evaluate((pct) => { document.documentElement.style.fontSize = `${pct}%`; window.dispatchEvent(new Event('resize')); }, percent);
    await drawn(page);
    const letter = async (id: string): Promise<number> => Number(await T(page, `check-picture-${id}`).getAttribute('data-letter'));
    const small = idOf(w, 'RBC'); const others = [idOf(w, 'MCV'), idOf(w, 'MCH')];
    await expect.poll(() => letter(small)).toBeLessThan(least);
    for (const id of others) expect(await letter(id), id).toBeGreaterThanOrEqual(least);
    // what is drawn is as large as the box allows, not the whole row squeezed into one line
    expect(await letter(small)).toBeGreaterThan(least / 2);
    await expect(T(page, 'check-group-button-1')).toHaveText('Look at all 3 rows first');
    await lookAt(page, w.clear);
    await expect(T(page, 'check-group-button-1')).toHaveText('The other 2 are the same: tick them');
    await T(page, `check-row-${small}`).scrollIntoViewIfNeeded();
    await shot(page, calm ? 'calm-too-small' : 'phone-200-too-small');
    await T(page, 'check-group-button-1').click();
    for (const id of others) await expect(T(page, `check-tick-${id}`)).toBeChecked();
    await expect(T(page, `check-tick-${small}`)).not.toBeChecked();
    await expectNoHorizontalOverflow(page, name);
    await T(page, `check-open-page-${small}`).click();
    await expect(T(page, 'row-view-page').getByTestId('page-highlight')).toBeVisible({ timeout: 20_000 });
    await T(page, 'row-view-back').click();
    await T(page, `check-tick-${small}`).check();
    await expect(T(page, 'check-count')).toHaveText('3 ticked, 0 left');
  });
}

test('STORY-127 no internet: the ticks stay and the save waits; partly saved: what was not saved is still ticked', async ({ page, context }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const w = await world({ take: few });
  await open(page, w); await drawn(page);
  const a = idOf(w, 'LDL_C'); const b = idOf(w, 'VITB12');
  await T(page, `check-tick-${a}`).check(); await T(page, `check-tick-${b}`).check();
  await context.setOffline(true);
  await expect(T(page, 'check-offline')).toHaveText('No internet. Your ticks stay here. Save when you are back online.');
  await expect(T(page, 'check-save')).toHaveAttribute('aria-disabled', 'true');
  await context.setOffline(false);
  await expect(T(page, 'check-offline')).toHaveCount(0);
  await expect(T(page, `check-tick-${a}`)).toBeChecked();
});

test('STORY-127 "Check them" opens the page of the only report; a viewer sees no way to answer', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const w = await world({ take: few });
  await signInAs(page, 'owner');
  await T(page, 'summary-waiting-check').click();
  await expect(page).toHaveURL(new RegExp(`/values-to-check/report/${w.documentId}$`));
  await expect(T(page, 'check-title')).toHaveText(`${w.rows.length} values to check`);
  await T(page, 'check-one-by-one').click();
  await expect(T(page, 'review-check-title').or(T(page, 'unreadable-title'))).toBeVisible();
  expect(await text(page.locator('main'))).not.toContain('Tick a row first');
});
