// STORY-133 on the web: the new look on a laptop and on a phone, in the real app: Home with its lists and the chosen test, the emergency card, one report with its paper, Trends, Family, Settings, and the bar of a phone. Made-up people only.
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, signInAs } from './support/family.ts';
import { correctButton } from './support/new-look.ts';
import { docOf, seedReviewWorld } from './support/review.ts';
import { seedSummaryWorld } from './support/summary.ts';
import { startUpload } from './support/upload.ts';
import { seedCheckAll } from '../support/seed-check-all.ts';
import { pageAnswered, resize } from './support/viewport.ts';

let w: Awaited<ReturnType<typeof seedSummaryWorld>>;
test.beforeEach(async () => { requireEnv(); w = await seedSummaryWorld(db(), { roles: ['viewer'] }); });
test.setTimeout(240_000);

const T = (page: Page, id: string) => page.getByTestId(id);
const LAPTOP = { width: 1440, height: 900 }; const PHONE = { width: 390, height: 844 };
async function open(page: Page, size: { width: number; height: number }, look: 'standard' | 'calm' = 'standard', who: 'owner' | 'viewer' = 'owner'): Promise<void> {
  await page.setViewportSize(size);
  await db().exec(`update public.accounts set ui_mode = '${look}', ui_mode_chosen_at = now();`);
  await signInAs(page, who);
  await expect(T(page, 'summary-loading')).toHaveCount(0); await expect(T(page, 'home-results-loading')).toHaveCount(0);
}
const rows = (page: Page) => page.locator('[data-testid^="summary-card-"]');

test('STORY-133 AC1 AC3 AC4 Home on a laptop: the arrow keys go through all rows, the chosen one is large beside them, and its name leads to the test and back to the same row', async ({ page }) => {
  await open(page, LAPTOP);
  const all = rows(page); const n = await all.count(); expect(n).toBeGreaterThan(3);
  for (const id of ['summary-out', 'summary-panel']) await expect(T(page, id)).toBeVisible();
  await all.first().click(); await expect(all.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown'); await expect(all.nth(1)).toBeFocused(); await expect(all.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End'); await expect(all.nth(n - 1)).toBeFocused();
  await page.keyboard.press('Home'); await expect(all.first()).toBeFocused();
  const id = (await all.first().getAttribute('data-testid'))!;
  await expect(T(page, 'summary-panel-value')).toHaveText((await T(page, id.replace('summary-card-', 'summary-value-')).innerText()).trim());
  await expect(T(page, 'summary-panel-chart')).toBeVisible();
  await expectNoAxeViolations(page, 'Home on a laptop');
  await T(page, 'summary-panel-open').click(); await expect(T(page, 'trend-title')).toBeVisible();
  await expectNoAxeViolations(page, 'one test on a laptop');
  await T(page, 'trend-back').click(); await expect(T(page, id)).toBeFocused(); await expect(T(page, id)).toHaveAttribute('aria-selected', 'true');
});

test('STORY-133 AC2 "?" says what the bars mean, and Escape closes it with the focus back on it', async ({ page }) => {
  await open(page, LAPTOP);
  await T(page, 'about-bars').click(); await expect(T(page, 'about-bars-text')).toContainText('The grey part is the range on the report.');
  await page.keyboard.press('Escape'); await expect(T(page, 'about-bars-text')).toHaveCount(0); await expect(T(page, 'about-bars')).toBeFocused();
});

test('STORY-133 AC9 AC10 AC12 the emergency card: one press from Home, all of a long one is there, and nothing scrolls inside it, on a laptop and on a phone', async ({ page }) => {
  await open(page, LAPTOP);
  const allergies = ['Penicillin', 'Sulfa drugs', 'Ibuprofen and other painkillers of the same kind', 'Iodine contrast, used for a CT scan', 'Peanuts'];
  await db().exec(`delete from public.emergency_cards where profile_id = '${w.fam.owner.profileId}'; insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines) values ('${w.fam.owner.profileId}', 'AB-', array[${allergies.map((a) => `'${a}'`).join(', ')}], array['Type 2 diabetes'], array['Metformin 500 mg']);`);
  for (const size of [LAPTOP, PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size); await page.goto('/'); await expect(T(page, 'whose-button')).toBeVisible(); await T(page, 'home-emergency').click();
    await expect(T(page, 'ec-blood-group')).toHaveText('AB negative');
    await expect(T(page, 'ec-allergies').locator('li')).toHaveText(allergies.map((a) => a.replace(/(\d) /g, '$1 ')));
    const card = T(page, 'ec-object'); await expect(card).toHaveAttribute('data-shape', 'long');
    expect(await card.evaluate((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth].every((x) => x <= 1)), `${size.width}: nothing is cut`).toBe(true);
    await expectNoHorizontalOverflow(page, `the card at ${size.width}`); await expectNoAxeViolations(page, `the card at ${size.width}`);
    await T(page, 'ec-back').click(); await expect(T(page, 'home-title')).toBeVisible();
  }
});

test('STORY-133 AC21 AC22 AC14 AC15 on a laptop: the file is seen before it is saved, with its letters also when its fonts are in the file, and beside the values of the report afterwards', async ({ page }) => {
  await open(page, LAPTOP);
  const signs: string[] = []; page.on('request', (r) => { if (r.url().includes('/sign-download')) signs.push(r.url()); });
  await T(page, 'add-report').click(); await expect(T(page, 'upload-dialog-title')).toBeVisible(); await expectNoAxeViolations(page, 'Add a report');
  await page.keyboard.press('Escape'); await expect(T(page, 'add-report')).toBeFocused();
  expect(await startUpload(page, resolve(import.meta.dirname, '../../fixtures/embedded-fonts/report.pdf'), w.fam.owner.profileId)).toBe('review');
  /** How much of the row of a word is ink: a page without its letters has only the lines. */
  const ink = (css: string) => page.locator(css).first().evaluate(async (img: HTMLImageElement) => {
    await img.decode(); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d')!; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! + d[i + 1]! + d[i + 2]! < 300) dark++; return dark / (c.width * c.height);
  });
  await expect(page.locator('[data-testid="upload-paper"] img')).toBeVisible({ timeout: 30_000 });
  expect(await ink('[data-testid="upload-paper"] img'), 'the letters are drawn').toBeGreaterThan(0.002);
  expect(signs, 'nothing is asked of the server for it').toEqual([]);
  await expectNoAxeViolations(page, 'Check before saving');
  await T(page, 'upload-save').click(); await expect(T(page, 'upload-saved')).toBeVisible({ timeout: 40_000 }); await T(page, 'upload-done').click();
  await T(page, 'nav-reports').click(); await page.locator('[data-testid^="reports-row-"]').first().click();
  await expect(page.locator('[data-testid="report-paper"] img')).toBeVisible({ timeout: 30_000 });
  expect(await ink('[data-testid="report-paper"] img')).toBeGreaterThan(0.002);
  const values = page.locator('[data-testid="report-values"] [role="option"]'); const box = page.locator('[data-testid="page-highlight"]');
  await values.nth(0).click(); const first = (await box.boundingBox())!; await values.nth(1).click();
  await expect.poll(async () => (await box.boundingBox())!.y, { message: 'the frame goes to the row of the chosen value' }).toBeGreaterThan(first.y);
  expect(signs).toHaveLength(1);
  await expectNoAxeViolations(page, 'one report on a laptop');
});

test('STORY-133 AC13 "Continue with Google" has Google\'s colours in every theme, on a light and on a dark page', async ({ page }) => {
  await page.goto('/');
  for (const palette of ['green', 'wine', 'blue', 'graphite']) for (const mode of ['light', 'dark']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), ['fhr.appearance', JSON.stringify({ palette, mode })]);
    await page.reload();
    const button = T(page, 'signin-google'); await expect(button).toHaveText('Continue with Google');
    expect(await button.evaluate((e) => { const c = getComputedStyle(e); const sign = e.querySelector('img')!; return [c.backgroundColor, c.color, c.fontSize, c.lineHeight, c.fontWeight, sign.width, sign.height]; }), `${palette} ${mode}`).toEqual(['rgb(19, 19, 20)', 'rgb(227, 227, 227)', '14px', '20px', '500', 18, 18]);
    expect(await button.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('rgb(142, 145, 143)');
  }
  await expectNoAxeViolations(page, 'the sign-in page, graphite, dark');
});

test('STORY-133 AC14 a report on a laptop: its name, whose it is and when in the top line, and what is seldom needed behind the three dots', async ({ page }) => {
  await open(page, LAPTOP);
  const doc = (await db().rows(`select id from public.documents where profile_id = '${w.main}' limit 1`))[0]![0]!;
  await db().exec(`update public.documents set doc_date = '2026-06-14', lab_or_hospital = 'Example Diagnostics Lab', doctor = 'Dr. Example', labels = array['not_optimised'], is_handwritten = true, removed_page_count = 2 where id = '${doc}';`);
  await page.goto(`/reports/${doc}`);
  await expect(T(page, 'report-title')).toHaveText('Lab report');
  await expect(T(page, 'report-person')).toHaveText(`${w.fam.owner.name}, 14 Jun 2026`);
  await expect(T(page, 'report-lab')).toHaveText('Example Diagnostics Lab, Dr. Example');
  for (const id of ['report-added-by', 'report-values-line']) await expect(T(page, id)).toBeHidden();
  await T(page, 'report-more').click();
  await expect(T(page, 'report-added-by')).toBeVisible();
  await expect(T(page, 'report-values-line')).toHaveCount(0); // every value of this report is in Trends and on the page, so nothing is left to say
  await expect(T(page, 'report-chip-handwritten')).toContainText('Handwritten');
  await expect(T(page, 'report-removed-pages')).toContainText('2 blank pages removed');
  await expect(T(page, 'report-not-optimised-line')).toBeVisible();
  await expectNoAxeViolations(page, 'a report with its details open');
  await db().exec(`update public.documents set doc_date = null, lab_or_hospital = null, doctor = null where id = '${doc}';`);
  await page.reload();
  await expect(T(page, 'report-person')).toHaveText(`${w.fam.owner.name}, No date`);
  await expect(T(page, 'report-lab')).toHaveCount(0);
});

test('STORY-133 AC19 AC20 Family and Settings on a laptop: going to a person\'s results makes them the current one; a colour applies at once and stays', async ({ page }) => {
  await open(page, LAPTOP);
  await T(page, 'nav-family').click(); const people = page.getByRole('option'); await people.nth(1).click();
  const name = (await T(page, 'family-chosen').getByRole('heading').innerText()).trim(); await expectNoAxeViolations(page, 'Family on a laptop');
  await T(page, 'family-to-home').click(); await expect(T(page, 'home-title')).toContainText(name);
  await T(page, 'account-open').click(); await T(page, 'account-settings').click();
  await page.getByRole('radio', { name: 'Wine' }).check({ force: true }); await expect(page.locator('html')).toHaveAttribute('data-palette', 'wine');
  await page.getByRole('radio', { name: 'Dark' }).check(); await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark'); await expectNoAxeViolations(page, 'Settings in Wine, dark');
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-palette', 'wine');
});

test('STORY-133 AC25 AC27 a phone: rows that open their test, the bar with Add from every page, and Settings and Activity behind the name', async ({ page }) => {
  await open(page, PHONE);
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Add', 'Trends', 'Family']);
  await expectNoAxeViolations(page, 'Home on a phone');
  const id = (await rows(page).first().getAttribute('data-testid'))!; await rows(page).first().click();
  await expect(T(page, 'trend-title')).toBeVisible(); await T(page, 'trend-back').click(); await expect(T(page, id)).toBeFocused();
  for (const [nav, title] of [['nav-family', 'family-title'], ['nav-reports', 'reports-title'], ['nav-trends', 'trends-title']] as const) {
    await T(page, nav).click(); await expect(T(page, title)).toBeVisible(); await expectNoAxeViolations(page, `${title} on a phone`);
    await T(page, 'add-report').click(); await expect(T(page, 'upload-choose-file')).toBeVisible(); await T(page, 'upload-dialog-close').click(); await expect(T(page, 'add-report')).toBeVisible();
  }
  await T(page, 'nav-home').click(); await T(page, 'whose-button').click(); await expectNoAxeViolations(page, 'the sheet behind the name');
  await T(page, 'whose-settings').click(); await expect(T(page, 'settings-title')).toBeVisible(); await expectNoAxeViolations(page, 'Settings on a phone');
  await T(page, 'settings-activity').click(); await expect(T(page, 'activity-title')).toBeVisible();
});

test('STORY-133 AC27 a viewer has no "Add" on a phone', async ({ page }) => {
  await open(page, PHONE, 'standard', 'viewer');
  await expect(page.locator('.appnav-item')).toHaveText(['Home', 'Reports', 'Trends', 'Family']);
});

test('STORY-133 AC28 a phone at 320, 360 and 390 px and with text at 200%: no page scrolls sideways, and every control of the page is at least 48 px high', async ({ page }) => {
  await open(page, PHONE);
  for (const path of ['/', '/reports', '/trends', '/family', `/family/person/${w.fam.owner.profileId}`, '/settings', '/activity', '/values-to-check']) {
    await page.goto(path); await expect(page.locator('h1').first()).toBeVisible(); await page.waitForLoadState('networkidle');
    for (const width of [320, 360, 390]) for (const size of ['100%', '200%']) {
      await resize(page, { width, height: 700 }); await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await pageAnswered(page);
      await expectNoHorizontalOverflow(page, `${path} at ${width}, text ${size}`);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); await pageAnswered(page);
    const low = await page.locator('main :is(a, button), header :is(a, button), .appnav button').evaluateAll((els) => els.filter((e) => e.getClientRects().length && !e.matches('.look-disclaimer a, .look-icon-button, .look-disclaimer *')).filter((e) => e.getBoundingClientRect().height < 47.5).map((e) => `${e.getAttribute('data-testid') ?? e.textContent} ${e.getBoundingClientRect().height}`));
    expect(low, path).toEqual([]);
  }
});

test('STORY-133 AC31 the date of a value leads to the page of its report with the row framed, from Home on a laptop and from a test on a phone, and back to the date', async ({ page }) => {
  await open(page, LAPTOP);
  const see = T(page, 'summary-panel-see');
  await expect(see).toHaveAccessibleName(/^See on report: .+, \d{1,2} [A-Z][a-z]{2} \d{4}$/);
  await see.click();
  await expect(T(page, 'see-on-report')).toBeVisible();
  await T(page, 'report-page-back').click(); await expect(T(page, 'see-on-report')).toHaveCount(0); await expect(see).toBeFocused();
  await resize(page, PHONE);
  await rows(page).first().click();
  const newest = T(page, 'trend-latest-see'); await page.mouse.move(0, 0); await expect(newest).toHaveCSS('text-decoration-line', 'none'); await expect(newest.locator('svg')).toBeVisible();
  await newest.hover(); await expect(newest).toHaveCSS('text-decoration-line', 'underline');
  await newest.click();
  await expect(T(page, 'see-on-report')).toBeVisible();
  await expectNoAxeViolations(page, 'the page over a test on a phone');
  await T(page, 'report-page-back').click(); await expect(newest).toBeFocused();
});

test('STORY-133 AC15 STORY-070 AC2 one visit to a report on a laptop is one link and one entry in Activity: a page is turned, another value chosen and the page opened large, and nothing new is asked for', async ({ page }) => {
  const doc = docOf(await seedReviewWorld(db()), 'A'); // a report with a real file
  await page.setViewportSize(LAPTOP); await signInAs(page, 'owner');
  const views = async () => Number((await db().rows(`select count(*) from public.activity_log where action = 'view' and document_id = '${doc}'`))[0]![0]);
  const signs: string[] = []; page.on('request', (r) => { if (r.url().includes('/functions/v1/sign-download') && r.method() === 'POST') signs.push(r.url()); });
  const before = await views();
  await page.goto(`/reports/${doc}`); await expect(T(page, 'report-paper-open')).toBeVisible({ timeout: 30_000 });
  const next = T(page, 'report-paper-next'); if (await next.count()) { await next.click(); await expect(T(page, 'report-paper-open')).toBeVisible(); }
  await T(page, 'report-values').getByRole('option').last().click();
  await expect(T(page, 'report-paper-open')).toBeVisible(); await T(page, 'report-paper-open').click();
  await expect(T(page, 'report-page-back')).toBeVisible(); await T(page, 'report-page-back').click();
  await expect(T(page, 'report-paper-open')).toBeVisible();
  expect(signs).toHaveLength(1); expect(await views() - before).toBe(1);
});

test('STORY-133 AC14 AC26 back from "Add a missing value" the report is where it was, with the focus on that button, on a laptop, on a phone and in Calm', async ({ page }) => {
  const doc = (await db().rows(`select document_id from public.lab_values where profile_id = '${w.main}' and verification_status = 'confirmed' order by taken_on desc limit 1`))[0]![0]!;
  for (const [size, look] of [[{ width: 1280, height: 420 }, 'standard'], [PHONE, 'standard'], [PHONE, 'calm']] as const) {
    if (look === 'calm') { await db().exec(`update public.accounts set ui_mode = 'calm';`); await page.reload(); } else if (size === PHONE) await page.setViewportSize(size); else await open(page, size);
    await page.goto(`/reports/${doc}`);
    const add = T(page, 'report-add-value'); await add.click();
    await expect(T(page, 'missing-title')).toBeVisible();
    await T(page, 'missing-back').click();
    await expect(add, `${look} ${size.width}`).toBeFocused(); await expect(add).toBeInViewport({ ratio: 1 });
  }
});

for (const [sign, range, size, where] of [['<50', `'< 100', ref_low = null, ref_high = 100`, LAPTOP, 'a laptop'], ['>=50', `'> 40', ref_low = 40, ref_high = null`, LAPTOP, 'a laptop'], ['<50', `'< 100', ref_low = null, ref_high = 100`, PHONE, 'a phone']] as const) {
  test(`STORY-133 AC17 AC31 a result printed as "${sign}" on ${where}: its report opens from Home and from the page of its test with the row of the value, and it can be corrected there`, async ({ page }) => {
    const id = (await db().rows(`select id from public.lab_values where profile_id = '${w.main}' and marker_code = 'LDL_C' and verification_status = 'confirmed' order by taken_on desc limit 1`))[0]![0]!;
    // as a signed value is stored: the printed text and unit, no normalised number
    await db().exec(`update public.lab_values set value_original = '${sign}', value_normalised = null, unit_normalised = null, ref_range_text = ${range}, flag = null where id = '${id}'`);
    await open(page, size);
    const row = T(page, 'summary-card-LDL_C'); await expect(row).toContainText(sign);
    await row.click();
    if (size === LAPTOP) {
      await expect(T(page, 'summary-panel')).toContainText(sign);
      await T(page, 'summary-panel-see').click(); await expect(T(page, 'see-on-report')).toBeVisible();
      await T(page, 'report-page-back').click(); await T(page, 'summary-panel').getByRole('link').first().click();
    }
    await expect(T(page, 'trend-latest')).toContainText(sign); await expect(T(page, `trend-result-${id}`)).toContainText(sign);
    await T(page, `trend-row-see-${id}`).click();
    if (size === PHONE) { await expect(T(page, 'see-on-report')).toBeVisible(); await T(page, 'report-page-back').click(); await page.goto(`/reports/${(await db().rows(`select document_id from public.lab_values where id = '${id}'`))[0]![0]!}`); }
    await (await correctButton(page, id)).click();
    await expect(page.locator('.value-sheet')).toBeVisible(); await expect(page.locator('.value-sheet')).toContainText('50');
  });
}

test('STORY-133 AC32 after a first report "All unverified" stands once beside the heading and stays in view; one checked value brings the word back to the rows', async ({ page }) => {
  await db().exec(`update public.lab_values set verification_status = 'auto_accepted' where profile_id = '${w.main}' and verification_status = 'confirmed';`);
  await open(page, { width: 390, height: 500 });
  const said = T(page, 'summary-out-unverified'); await expect(said).toHaveText('All unverified');
  await expect(T(page, 'summary-out').locator('[data-testid^="summary-unverified-"]')).toHaveCount(0);
  await T(page, 'summary-out').locator('[data-testid^="summary-card-"]').last().evaluate((e) => window.scrollTo(0, window.scrollY + e.getBoundingClientRect().bottom - 200));
  await expect(said).toBeInViewport({ ratio: 1 });
  await T(page, 'about-bars').click(); await expect(T(page, 'about-bars-text')).toContainText('A hollow mark means that nobody has checked the value yet.');
  await expectNoAxeViolations(page, 'Home with nothing checked');
  await db().exec(`update public.lab_values set verification_status = 'confirmed' where id = (select id from public.lab_values where profile_id = '${w.main}' and marker_code = 'K' and verification_status = 'auto_accepted' order by taken_on desc limit 1);`);
  await page.reload();
  await expect(rows(page).first()).toBeVisible(); await expect(said).toHaveCount(0);
  await expect(T(page, 'summary-out').locator('[data-testid^="summary-unverified-"]').first()).toBeVisible();
});

test('STORY-133 AC30 Calm has the card of the look at its own text sizes, the way to it is the card, and nothing is cut at 320 px and 200% text', async ({ page }) => {
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at) values ('${w.main}', 'AB-', array['Penicillin', 'Iodine contrast, used for a CT scan'], array['Type 2 diabetes'], array['Metformin 500 mg'], 'Test Contact', 'daughter', '+91 70000 11223', now());`);
  await open(page, { width: 320, height: 640 }, 'calm');
  const way = T(page, 'home-emergency'); const size = (id: string) => T(page, id).evaluate((e) => getComputedStyle(e).fontSize);
  expect([await size('home-emergency'), (await way.boundingBox())!.height >= 64]).toEqual(['20px', true]);
  await way.click();
  await expect(T(page, 'ec-object').or(T(page, `ec-person-${w.main}`))).toBeVisible();
  if (await T(page, `ec-person-${w.main}`).count()) await T(page, `ec-person-${w.main}`).click();
  await expect(T(page, 'ec-object')).toBeVisible(); await expect(T(page, 'ec-blood-group')).toHaveText('AB negative');
  expect([await size('ec-title'), await size('ec-allergies'), await size('ec-contact-name')]).toEqual(['36px', '26px', '22px']);
  await expect(T(page, 'ec-call')).toBeInViewport({ ratio: 1 }); await expect(T(page, 'ec-call')).toHaveAttribute('href', 'tel:+917000011223');
  for (const percent of ['100%', '200%']) {
    await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, percent); await pageAnswered(page);
    await expectNoHorizontalOverflow(page, `the card in Calm at ${percent}`); await expectNoAxeViolations(page, `the card in Calm at ${percent}`);
    expect(await T(page, 'ec-object').evaluate((o) => { const b = o.getBoundingClientRect(); return [...o.querySelectorAll('h1, h2, p, li')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > b.right + 0.5 || r.bottom > b.bottom + 0.5 || e.scrollWidth > e.clientWidth + 1; }).length; }), percent).toBe(0);
  }
});

test('STORY-133 AC34 the page that checks a report shows at least 8 rows on a laptop, each row of the paper in one line with letters of 12 px or more, and no hint stands over two neighbours', async ({ page }) => {
  const report = await seedCheckAll(db(), { profile: w.main });
  await open(page, LAPTOP); await page.goto(`/values-to-check/report/${report.documentId}`);
  await expect(T(page, 'check-bar')).toBeVisible({ timeout: 45_000 }); await expect(page.locator('[data-testid^="check-picture-loading-"]')).toHaveCount(0, { timeout: 60_000 });
  await expect(T(page, 'check-intro')).toHaveText('Tick the rows that match your paper.');
  await T(page, 'check-jump-clear').click();
  const seen = () => page.evaluate(() => { const end = document.querySelector('[data-testid="check-bar"]')!.getBoundingClientRect().top; return [...document.querySelectorAll('li[data-testid^="check-row-"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= end; }).length; });
  expect(await seen()).toBeGreaterThanOrEqual(8);
  const first = T(page, 'check-group-1').locator('li');
  const strips = await first.locator('button.check-strip').evaluateAll((e) => e.map((x) => [Number(x.getAttribute('data-letter')), new Set([...x.querySelectorAll('.check-strip-line:last-child .picture-cut')].map((c) => Math.round(c.getBoundingClientRect().top))).size]));
  expect(strips).toHaveLength(8); for (const [letter, lines] of strips) { expect(letter).toBeGreaterThanOrEqual(12); expect(lines).toBe(1); }
  const hints = await page.locator('li[data-testid^="check-row-"]').evaluateAll((e) => e.map((li) => [...li.querySelectorAll('p.check-doubt')].map((p) => p.textContent)));
  for (let i = 1; i < hints.length; i++) for (const words of hints[i]!) expect(hints[i - 1], `row ${i + 1}`).not.toContain(words);
  await expectNoAxeViolations(page, 'the page that checks a report'); await expectNoHorizontalOverflow(page, 'the page that checks a report');
});

test('STORY-133 AC30 the top of a Calm tab: the name and Settings on one line at 360 px, one button for what waits, and a long name moves nothing below', async ({ page }) => {
  await open(page, { width: 360, height: 800 }, 'calm');
  const [name, settings] = [(await T(page, 'whose-button').boundingBox())!, (await T(page, 'settings-open').boundingBox())!];
  expect(Math.abs(name.y + name.height / 2 - settings.y - settings.height / 2)).toBeLessThanOrEqual(2); expect(name.x + name.width).toBeLessThanOrEqual(settings.x);
  expect([name.height >= 56, settings.height >= 64]).toEqual([true, true]);
  await expect(T(page, 'review-card').getByRole('button')).toHaveCount(1); await expect(T(page, 'review-card-check')).toHaveText(/^Check \d+ values?$/);
  const before = (await T(page, 'home-title').boundingBox())!.y;
  await db().exec(`update public.profiles set full_name = 'Ananya Krishnamurthy' where id = '${w.main}'`);
  await page.reload(); await expect(T(page, 'whose-name')).toContainText('Ananya Krishnamurthy'); expect((await T(page, 'home-title').boundingBox())!.y).toBe(before);
  await T(page, 'calm-tab-reports').click(); await expect(page.locator('a.report-row').first()).toBeVisible(); await expectNoAxeViolations(page, 'the list of reports in Calm');
});

test('STORY-133 AC30 Calm keeps its list of reports: the kind and the date are bold and stand on one line where they fit, and a report is no taller than before', async ({ page }) => {
  await open(page, LAPTOP, 'calm'); await page.goto('/reports');
  for (const width of [1440, 390]) {
    await resize(page, { width, height: 844 }); const row = page.locator('.report-row').first(); await expect(row).toBeVisible();
    for (const part of ['.report-date', '.report-row-head']) await expect(row.locator(part)).toHaveCSS('font-weight', '700');
    const [head, date] = [(await row.locator('.report-row-head').boundingBox())!, (await row.locator('.report-date').boundingBox())!];
    if (width === 1440) expect(date.y - head.y, 'on one line').toBeLessThan(date.height / 2);
    // today's site, measured: 154 with one line of pills, 42 more where the date takes a line of its own, 52 more for a second pill
    expect((await row.boundingBox())!.height, `${width}`).toBeLessThanOrEqual(width === 1440 ? 154 : 196);
  }
});

test('STORY-133 AC8 Calm keeps its layout: no list, no bar with Add, the cards and the three tabs', async ({ page }) => {
  await open(page, LAPTOP, 'calm');
  await expect(page.locator('.look-results, .look-phone-results, .appnav')).toHaveCount(0); await expect(page.locator('.summary-card').first()).toBeVisible();
  for (const id of ['calm-tab-home', 'calm-tab-reports', 'calm-tab-trends']) await expect(T(page, id)).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.hasAttribute('data-compact'), document.documentElement.hasAttribute('data-phone')])).toEqual([false, false]);
});

test('STORY-133 AC25 a large number on a phone keeps its bar and its range at 320, 360 and 390 px, at least 8 px from the number, and stands whole on one line in Trends', async ({ page }) => {
  const big = async (code: string, value: number, text: string, lo: number, hi: number) => db().exec(`update public.lab_values set value_original = '${value}', value_normalised = ${value}, unit_original = unit_normalised, ref_range_text = '${text}', ref_low = ${lo}, ref_high = ${hi}, flag = null where profile_id = '${w.main}' and marker_code = '${code}'`);
  await big('CHOL_TOTAL', 1245000, '150000 - 410000', 150000, 410000); await big('LDL_C', 28400, '4000 - 11000', 4000, 11000);
  await open(page, PHONE);
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 }); await page.goto('/');
    for (const [code, number, low] of [['CHOL_TOTAL', '12,45,000', '1,50,000'], ['LDL_C', '28,400', '4,000']] as const) {
      const row = T(page, `summary-card-${code}`); const value = T(page, `summary-value-${code}`); const bar = row.locator('.range-line svg');
      await expect(value).toHaveText(number); await expect(bar, `${code} at ${width} has its bar`).toBeVisible(); await expect(row.locator('.look-result__bar')).toContainText(low);
      const [b, v, r] = [(await bar.boundingBox())!, (await value.boundingBox())!, (await row.boundingBox())!];
      expect(b.width, `${code} at ${width}: wide enough`).toBeGreaterThanOrEqual(125);
      expect(b.x + b.width <= v.x - 8 || b.y >= v.y + v.height, `${code} at ${width}: the number does not touch the bar`).toBe(true);
      expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width + 1);
    }
    await expectNoHorizontalOverflow(page, `Home with large numbers at ${width}`);
    await page.goto('/trends'); const inList = T(page, 'trends-row-latest-CHOL_TOTAL'); await expect(inList).toHaveText('12,45,000');
    expect((await inList.boundingBox())!.height, `one line at ${width}`).toBeLessThan(30);
    const spark = (await T(page, 'trends-row-CHOL_TOTAL').locator('.look-chart').boundingBox())!; expect(spark.x + spark.width).toBeLessThanOrEqual((await inList.boundingBox())!.x + 1);
    await expectNoHorizontalOverflow(page, `Trends with large numbers at ${width}`);
  }
});

test('STORY-133 AC16 "Find a test" is at the end of the top line on a laptop and over the first group on a phone; it finds by another name and with a letter wrong, and says when there is nothing', async ({ page }) => {
  await open(page, LAPTOP);
  for (const size of [LAPTOP, PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size); await page.goto('/trends');
    const all = page.locator('[data-testid^="trends-row-"].look-cell'); await expect(all.first()).toBeVisible(); const n = await all.count();
    const find = page.getByLabel('Find a test'); const box = (await find.boundingBox())!; const first = (await page.locator('.look-trends__name').first().boundingBox())!;
    expect(box.y + box.height, `${size.width}: over the first group`).toBeLessThanOrEqual(first.y);
    if (size === LAPTOP) { expect(Math.round(box.width)).toBe(240); expect(box.y).toBeLessThan((await T(page, 'trends-title').boundingBox())!.y + 40); } else await expect(page.getByText('Find a test', { exact: true })).toBeVisible();
    await find.fill('cholestrol'); await expect(T(page, 'trends-row-CHOL_TOTAL')).toBeVisible(); expect(await all.count()).toBeLessThan(n);
    await find.fill('zzzz'); await expect(T(page, 'trends-no-match')).toBeVisible(); await expect(all).toHaveCount(0);
    await find.fill(''); await expect(all).toHaveCount(n);
    await expectNoAxeViolations(page, `Trends with its search at ${size.width}`); await expectNoHorizontalOverflow(page, `Trends with its search at ${size.width}`);
  }
});

test('STORY-133 AC16 several tests in one chart: a group with an arrow opens it, no name lies on a line, its marks are explained only where they are in it, and no line has the colour of High', async ({ page }) => {
  await open(page, LAPTOP); await page.goto('/trends');
  const way = T(page, 'trends-preset-cholesterol'); await expect(way.locator('svg')).toBeVisible();
  await expect(page.locator('.look-trends__name').filter({ hasNot: page.locator('button') }).locator('svg')).toHaveCount(0);
  await way.click(); await expect(T(page, 'trend-chart-1')).toBeVisible();
  await expect(page.locator('[data-testid^="trend-endlabel-"]')).toHaveCount(0);
  const kinds = await page.locator('[data-testid^="trend-shape-"]').allTextContents(); const key = (await T(page, 'trend-key-1').textContent())!;
  for (const [mark, word] of [['circle', 'Circle'], ['triangle-up', 'Triangle up'], ['triangle-down', 'Triangle down'], ['diamond', 'Diamond'], ['hollow', 'Hollow'], ['badge', 'Broken link']] as const) expect(key.includes(word), word).toBe(kinds.some((k) => k.split(' ').includes(mark)));
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const c = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); const rgb = (n: string) => { const h = s.getPropertyValue(n).trim().replace('#', ''); return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)); }; return { high: rgb('--color-high'), error: rgb('--color-error'), two: rgb('--color-chart-series2') }; });
    for (const other of [c.high, c.error]) expect(Math.hypot(...c.two.map((x, i) => x - other[i]!)), scheme).toBeGreaterThan(100);
  }
});

test('STORY-133 AC14 AC15 a report says over its page that the family sees the opening, before and after a download, and what a bar is behind one "?"; who may not check reads how many wait', async ({ page }) => {
  const doc = docOf(await seedReviewWorld(db()), 'A');
  await page.setViewportSize(LAPTOP); await signInAs(page, 'owner');
  for (const size of [LAPTOP, { width: 1024, height: 768 }, PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size); await page.goto(`/reports/${doc}`); await expect(T(page, 'report-values')).toBeVisible({ timeout: 30_000 });
    const note = page.getByText('Your family sees in Activity that you opened it.').filter({ visible: true }); await expect(note).toHaveCount(1);
    if (size.width <= 1024 && size !== PHONE && size.width > 600) await expect(T(page, 'report-paper-way')).toHaveText(/^Page 1( of \d+)?$/);
    const bars = await page.locator('[data-testid="report-values"] .range-line svg').count(); await expect(T(page, 'about-bars')).toHaveCount(bars > 0 ? 1 : 0);
    await T(page, 'report-open').click(); await expect(T(page, 'report-open-started')).toBeVisible({ timeout: 30_000 }); await expect(T(page, 'report-open-copy')).toBeVisible();
    await expect(note).toHaveCount(1);
    await expectNoAxeViolations(page, `a report at ${size.width}`); await expectNoHorizontalOverflow(page, `a report at ${size.width}`);
  }
});

test('STORY-133 AC17 the page of a test: every converted result says what its report printed, the lab stands under the date, "Correct" is one press after the date, and the person can be changed there, on a laptop and on a phone', async ({ page }) => {
  const ids = (await db().rows(`select id, document_id from public.lab_values where profile_id = '${w.main}' and marker_code = 'CHOL_TOTAL' and verification_status = 'confirmed' order by taken_on desc`)).map((r) => [r[0]!, r[1]!] as const);
  expect(ids.length).toBeGreaterThan(1); const older = ids[1]![0];
  await db().exec(`update public.lab_values set value_original = '5.8', unit_original = 'mmol/L', ref_range_text = '< 5.2' where profile_id = '${w.main}' and marker_code = 'CHOL_TOTAL'; update public.documents set lab_or_hospital = 'Example Diagnostics Lab' where profile_id = '${w.main}';`);
  await open(page, LAPTOP);
  for (const size of [LAPTOP, PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size); await page.goto('/trends'); await T(page, 'trends-row-CHOL_TOTAL').click();
    const list = T(page, 'trend-results').locator('li'); await expect(list.first()).toBeVisible();
    for (const [id] of ids) { await expect(T(page, `trend-row-reported-${id}`)).toHaveText(/^Reported as 5\.8 mmol\/L$/); await expect(T(page, `trend-row-lab-${id}`)).toHaveText('Example Diagnostics Lab'); }
    const heights = await list.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height))); expect(Math.max(...heights) - Math.min(...heights), `one height of row at ${size.width}`).toBeLessThanOrEqual(1);
    await expectNoHorizontalOverflow(page, `a test at ${size.width}`); await expectNoAxeViolations(page, `a test with its labs at ${size.width}`);
    // one press on the date, one on "Correct": over the test on a phone, over the paper of the report on a laptop
    await T(page, `trend-row-see-${older}`).click();
    await T(page, size === LAPTOP ? `report-value-change-${older}` : 'report-page-correct').click();
    await expect(T(page, 'see-on-report')).toHaveCount(0);
    await expect(page.locator('.value-sheet')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.value-sheet')).toHaveCount(0);
    if (size !== LAPTOP) { await expect(T(page, `trend-row-see-${older}`)).toBeFocused(); await expect(T(page, 'trend-title')).toBeVisible(); }
  }
  // another person is chosen on the page itself: nothing of the first one is left
  for (const size of [LAPTOP, PHONE]) {
    await page.setViewportSize(size); await page.goto('/trends'); await T(page, 'whose-button').click(); await page.locator('[data-whose-row]').first().click();
    await T(page, 'trends-row-CHOL_TOTAL').click(); const was = (await T(page, 'trend-person').textContent())!;
    await T(page, 'whose-button').click(); await page.locator('[data-whose-row]:not([aria-current="true"])').first().click();
    await expect(T(page, `trend-result-${ids[0]![0]}`)).toHaveCount(0); await expect(T(page, 'whose-button')).not.toContainText(was);
  }
});

test('STORY-133 AC1 AC25 an older High says under its row that a newer result could not be judged, and a converted number says what the paper says, on every such row, at 1440, 1024, 390 and 320 px', async ({ page }) => {
  const last = async (code: string) => (await db().rows(`select id from public.lab_values where profile_id = '${w.main}' and marker_code = '${code}' and verification_status in ('confirmed', 'auto_accepted') order by taken_on desc limit 2`)).map((r) => r[0]!);
  const [newer, older] = await last('LDL_C');
  // the newest LDL cannot be judged ("<150" for "< 100"), the one before is High; total cholesterol was printed in another unit
  await db().exec(`update public.lab_values set value_original = '<150', value_normalised = null, unit_normalised = null, unit_original = 'mg/dL', ref_range_text = '< 100', ref_low = null, ref_high = 100, flag = null where id = '${newer}';
    update public.lab_values set value_original = '151', value_normalised = 151, unit_original = 'mg/dL', unit_normalised = 'mg/dL', ref_range_text = '< 100', ref_low = null, ref_high = 100, flag = null where id = '${older}';
    update public.lab_values set value_original = '5.8', unit_original = 'mmol/L', value_normalised = 224.3, unit_normalised = 'mg/dL', ref_range_text = '< 5.2', ref_low = null, ref_high = 5.2, flag = null where id = '${(await last('CHOL_TOTAL'))[0]}';`);
  await open(page, LAPTOP);
  for (const size of [LAPTOP, { width: 1024, height: 768 }, PHONE, { width: 320, height: 640 }]) {
    await page.setViewportSize(size); await page.goto('/'); await expect(rows(page).first()).toBeVisible();
    const ldl = T(page, 'summary-card-LDL_C'); const chol = T(page, 'summary-card-CHOL_TOTAL');
    const note = ldl.getByText(/^Newer result: <150 mg\/dL on \d{1,2} [A-Z][a-z]{2} \d{4}, Can't tell if High or Low\.$/); await expect(note, `${size.width}`).toBeVisible();
    await expect(T(page, 'summary-value-LDL_C')).toHaveText('151');
    await expect(chol.getByText(/^Report: 5\.8 mmol\/L$/)).toBeVisible(); await expect(page.getByText(/^Report: /)).toHaveCount(1); // no other number is converted
    // under the row: below its number, from the row's start, inside it; the columns of the row are those of the others
    const [n, v, r, other] = [(await note.boundingBox())!, (await T(page, 'summary-value-LDL_C').boundingBox())!, (await ldl.boundingBox())!, (await T(page, 'summary-value-CHOL_TOTAL').boundingBox())!];
    expect(n.y, `${size.width}: under the number`).toBeGreaterThanOrEqual(v.y + v.height - 6); expect(n.x - r.x).toBeLessThan(40); expect(n.y + n.height).toBeLessThanOrEqual(r.y + r.height + 1); expect(Math.abs(v.x + v.width - other.x - other.width), `${size.width}: one right edge`).toBeLessThanOrEqual(1);
    // a listener hears both once
    const said = await ldl.evaluate((e) => { if (e.hasAttribute('aria-label')) return e.getAttribute('aria-label')!; const c = e.cloneNode(true) as HTMLElement; c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent ?? ''; });
    expect(said.match(/newer result/gi), `${size.width}: ${said}`).toHaveLength(1);
    await expectNoHorizontalOverflow(page, `Home with a newer result at ${size.width}`); await expectNoAxeViolations(page, `Home with a newer result at ${size.width}`);
  }
});

test('STORY-133 AC17 a person who may not correct has no "Correct" on the page that lies over a test', async ({ page }) => {
  await open(page, PHONE, 'standard', 'viewer');
  await page.goto('/trends'); await T(page, 'whose-button').click(); await page.locator('[data-whose-row]', { hasText: w.fam.owner.name }).first().click();
  await page.locator('.look-cell').first().click(); await T(page, 'trend-latest-see').click();
  await expect(T(page, 'report-page-title')).toBeVisible(); await expect(T(page, 'report-page-report')).toBeVisible({ timeout: 30_000 });
  await expect(T(page, 'report-page-correct')).toHaveCount(0);
});

for (const who of ['owner', 'viewer'] as const) {
  test(`STORY-133 AC23 with no report at all Home, Reports and Trends say so, on a laptop and on a phone: ${who === 'owner' ? 'one "Add a report" stands under the words' : 'a viewer has no button'}`, async ({ page }) => {
    await db().exec(`delete from public.lab_values; delete from public.documents;`);
    await open(page, LAPTOP, 'standard', who);
    for (const size of [LAPTOP, PHONE]) for (const path of ['/', '/reports', '/trends']) {
      await page.setViewportSize(size); await page.goto(path);
      const said = T(page, path === '/' ? 'summary-empty' : path === '/reports' ? 'reports-empty' : 'trends-empty'); await expect(said, `${path} ${size.width}`).toBeVisible();
      const add = page.locator('#root').getByRole('button', { name: 'Add a report' }).filter({ visible: true }); await expect(add, `${path} ${size.width}`).toHaveCount(who === 'owner' ? 1 : 0);
      if (who === 'owner') expect((await add.boundingBox())!.y, 'under the words').toBeGreaterThan((await said.boundingBox())!.y);
      await expectNoHorizontalOverflow(page, `${path} with nothing at ${size.width}`); await expectNoAxeViolations(page, `${path} with nothing at ${size.width}`);
      await page.screenshot({ path: test.info().outputPath(`empty-${who}-${path.slice(1) || 'home'}-${size.width}.png`) });
    }
  });
}
