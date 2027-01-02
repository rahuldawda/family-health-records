// STORY-114: correct a value from the Trends screens, against the real stack. Made-up people and values only.
import { expect, test, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { T, expectNoAxe, expectTabState, mainPoints, openDetails, openTest, openTrends, pageOverflowsX, point, seedTrendsWorld, storageDump, watchTraffic, type World } from './support/trends.ts';
import { pageAnswered, resize } from './support/viewport.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedTrendsWorld(db()); });

/** The newest LDL value: the one a person would open. */
const latest = () => mainPoints('LDL_C').at(-1)!;
const row = async (id: string) => (await db().rows(`select value_original, verification_status, coalesce(flag, ''), version from public.lab_values where id = '${id}'`))[0]!;
const entries = async (id: string) => db().rows(`select reason_code, coalesce(reason, '') from public.change_history where lab_value_id = '${id}' order by at`);

async function openChart(page: Page, role: 'owner' | 'viewer' = 'owner'): Promise<void> {
  await signInAs(page, role);
  await openTrends(page);
  if (role === 'viewer') { await T(page, 'whose-button').click(); await T(page, `whose-row-${w.main}`).click(); } // a viewer's own page is empty
  await expectTabState(page, 'content');
  await openTest(page, 'LDL_C');
}
async function toReason(page: Page, typed: string): Promise<void> {
  await T(page, 'value-correct').click();
  await expect(T(page, 'correct-title')).toBeFocused();
  await T(page, 'correct-field').fill(typed);
  await T(page, 'correct-next').click();
  await expect(T(page, 'reason-title')).toBeFocused();
}

test('STORY-114 AC5, AC6, AC13 from a point: correct, give a reason, and the chart shows it at once; nothing of it is in an address or the browser (web)', async ({ page }) => {
  const traffic = await watchTraffic(page);
  await openChart(page);
  const p = latest();
  await openDetails(page, p.id);
  await T(page, `trend-change-${p.id}`).click();
  await expect(T(page, 'value-sheet')).toBeVisible();
  await expect(T(page, 'trend-details'), 'the sheet takes the place of the details').toHaveCount(0);
  await expect(T(page, 'value-remove-ask')).toBeVisible();
  await expect(T(page, 'value-crop')).toBeVisible();
  await toReason(page, '87');
  await T(page, 'reason-save').click();
  await expect(T(page, 'reason-error')).toHaveText('Choose a reason.');
  expect((await row(p.id))[0], 'nothing is sent without a reason').toBe(p.text);
  await T(page, 'reason-option-other').click();
  await T(page, 'reason-text').fill('MARKERWORDS printed differently');
  await T(page, 'reason-save').click();
  await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
  await expect(T(page, 'value-read')).toContainText('87');
  await expect(T(page, 'value-read')).toContainText('Corrected');
  expect((await row(p.id)).slice(0, 2)).toEqual(['87', 'confirmed']);
  expect(await entries(p.id)).toEqual([['other', 'MARKERWORDS printed differently']]);
  await T(page, 'value-back').click();
  await expect(T(page, 'value-sheet')).toHaveCount(0);
  await expect(point(page, p.id), 'focus returns to the point').toBeFocused();
  await expect(point(page, p.id)).toHaveAttribute('aria-label', /, 87 .*, corrected$/);
  const kept = await storageDump(page);
  expect(kept).not.toContain('MARKERWORDS');
  expect(traffic.requests.filter((r) => r.url.includes('MARKERWORDS') || /value_original=/.test(r.url))).toEqual([]);
  expect(traffic.consoleTexts.join(' ')).not.toContain('MARKERWORDS');
  expect(await traffic.violations()).toEqual([]);
});

test('STORY-114 AC1, AC12 from "Show as list" by keyboard, Calm, 320 px at 200% text, dark: every step fits and has no axe violation (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await openChart(page);
  await T(page, 'trend-list-toggle-1').click();
  await resize(page, { width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  const p = latest();
  const button = T(page, `trend-row-change-${p.id}`);
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(T(page, 'value-title')).toBeFocused();
  const check = async (label: string) => {
    expect(await pageOverflowsX(page), `${label}: the page does not scroll sideways`).toBe(false);
    expect(await T(page, 'value-sheet').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${label}: nor does the sheet`).toBe(true);
    await expectNoAxe(page, label);
  };
  await check('the value');
  expect((await T(page, 'value-correct').boundingBox())!.height).toBeGreaterThanOrEqual(64);
  await T(page, 'value-correct').press('Enter');
  await expect(T(page, 'correct-title')).toBeFocused();
  await check('correct');
  await T(page, 'correct-next').press('Enter');
  await expect(T(page, 'correct-field-error')).toHaveText('Change something, or press Cancel.');
  await expect(T(page, 'correct-field')).toBeFocused();
  await T(page, 'correct-field').fill('87');
  await T(page, 'correct-next').press('Enter');
  await expect(T(page, 'reason-title')).toBeFocused();
  await T(page, 'reason-option-read_wrong').focus();
  await page.keyboard.press('Space');
  await check('why');
  // Escape goes one step back and keeps what was typed; again, to the value; again, closes
  await page.keyboard.press('Escape');
  await expect(T(page, 'correct-field')).toHaveValue('87');
  await page.keyboard.press('Escape');
  await expect(T(page, 'value-title')).toBeVisible();
  await T(page, 'value-back').press('Enter');
  await expect(T(page, 'value-sheet')).toHaveCount(0);
  await expect(button, 'focus returns to the row button').toBeFocused();
  expect((await row(p.id))[0]).toBe(p.text);
});

test('STORY-114 AC7, AC9 someone else changed it, then an answer that never arrives: nothing is overwritten and nothing untrue is said (web)', async ({ page }) => {
  await openChart(page);
  const p = latest();
  await openDetails(page, p.id);
  await T(page, `trend-change-${p.id}`).click();
  await toReason(page, '87');
  await T(page, 'reason-option-read_wrong').click();
  await db().exec(`update public.lab_values set value_original = '91', value_normalised = 91, version = version + 1 where id = '${p.id}'`);
  await T(page, 'reason-save').click();
  await expect(T(page, 'reason-conflict')).toContainText('It is now LDL');
  await expect(T(page, 'reason-conflict')).toContainText('91');
  await expect(T(page, 'correct-field')).toHaveValue('87');
  expect((await row(p.id))[0]).toBe('91');

  // the next save reaches the server, and its answer is lost: the value is read again
  await page.route('**/rest/v1/rpc/correct_reading', async (route) => { await route.fetch(); await route.abort(); });
  await T(page, 'correct-next').click();
  await T(page, 'reason-save').click();
  await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
  expect((await row(p.id))[0]).toBe('87');
  expect(await entries(p.id)).toHaveLength(1);
});

test('STORY-114 AC8 a viewer has no button; offline, the button is off and says why (web)', async ({ browser, baseURL }) => {
  const viewer = await (await browser.newContext({ baseURL })).newPage();
  await openChart(viewer, 'viewer');
  const p = latest();
  await openDetails(viewer, p.id);
  await expect(T(viewer, `trend-change-${p.id}`)).toHaveCount(0);
  await viewer.context().close();

  const owner = await (await browser.newContext({ baseURL })).newPage();
  await openChart(owner);
  await openDetails(owner, p.id);
  await expect(T(owner, `trend-change-${p.id}`)).toHaveText('Correct');
  await owner.context().setOffline(true);
  await expect(T(owner, `trend-change-${p.id}`)).toHaveAttribute('aria-disabled', 'true');
  await expect(T(owner, 'trend-details')).toContainText('Needs a connection');
  await owner.context().close();
});

test('STORY-114 AC15 the report page says who can remove a report, to those who may change it only (web)', async ({ browser, baseURL }) => {
  const doc = (await db().rows(`select id from public.documents where profile_id = '${w.main}' and status = 'ready' limit 1`))[0]![0]!;
  for (const [role, count] of [['owner', 1], ['viewer', 0]] as const) {
    const page = await (await browser.newContext({ baseURL })).newPage();
    await signInAs(page, role);
    await page.goto(`/reports/${doc}`);
    await expect(T(page, 'report-title')).toBeVisible();
    await expect(T(page, 'report-remove-ask')).toHaveCount(count);
    await page.context().close();
  }
});

/** A message that fits the window is wholly inside it. A taller one (large text, a wide font) cannot be: it starts at the window's top, uncovered, and fills the window. */
async function expectOnScreen(page: Page, id: string, what: string): Promise<void> {
  const size = () => T(page, id).evaluate((e) => ({ height: e.getBoundingClientRect().height, window: window.innerHeight }));
  const { height, window: tall } = await size();
  if (height <= tall) return expect(T(page, id), what).toBeInViewport({ ratio: 1 });
  await expect.poll(() => T(page, id).evaluate((e) => {
    const b = e.getBoundingClientRect();
    const seen = e.contains(document.elementFromPoint(b.left + b.width / 2, Math.max(b.top, 0) + 2));
    return b.top >= -0.5 && b.top <= 8 && b.bottom >= window.innerHeight - 0.5 && seen ? 'from the top, filling the window' : `top ${b.top}, bottom ${b.bottom}, window ${window.innerHeight}, seen ${seen}`;
  }), what).toBe('from the top, filling the window');
}
// design review of 2c6ffb96: after every "Save" the words that say what happened are inside the window, on a phone, also at 200% text
for (const look of ['standard', 'calm'] as const) for (const [width, height] of [[360, 640], [320, 568]] as const) for (const big of [false, true]) {
  test(`STORY-114 AC7, AC9 after "Save" what happened is on screen (${look}, ${width} by ${height}, ${big ? '200%' : '100%'} text) (web)`, async ({ page }) => {
    test.setTimeout(90_000);
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await resize(page, { width, height });
    await openChart(page);
    if (big) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    const p = latest();
    await T(page, 'trend-list-toggle-1').click();
    await T(page, `trend-row-change-${p.id}`).click();
    await toReason(page, '87');
    await T(page, 'reason-option-other').click();
    await expect(T(page, 'reason-text'), '"Something else" puts focus in its field').toBeFocused();
    await T(page, 'reason-option-read_wrong').click();
    const RPC = '**/rest/v1/rpc/correct_reading';
    const READ = '**/rest/v1/lab_values?*';
    const answer = async (status: number, message: string) => { await page.unroute(RPC); await page.route(RPC, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ message }) })); };
    const saveShows = async (id: string) => { await T(page, 'reason-save').click(); await expect(T(page, id)).toBeVisible(); await expectOnScreen(page, id, `${id} is on screen`); };
    await answer(400, 'rate_limited');
    await saveShows('reason-limit');
    await answer(500, '');
    await saveShows('reason-failed');
    await page.route(READ, (route) => route.abort());
    await saveShows('reason-unsure');
    await page.unroute(READ); await page.unroute(RPC);
    await db().exec(`update public.lab_values set value_original = '91', value_normalised = 91, version = version + 1 where id = '${p.id}'`);
    await saveShows('reason-conflict');
    await T(page, 'correct-next').click();
    await T(page, 'reason-save').click();
    await expect(T(page, 'changes-done')).toHaveText('Value corrected.');
    await expectOnScreen(page, 'changes-done', 'the saved message is on screen');
    await T(page, 'value-correct').click();
    await T(page, 'correct-field').fill('88');
    await T(page, 'correct-next').click();
    await T(page, 'reason-option-read_wrong').click();
    await answer(403, 'not_allowed');
    await saveShows('reason-refused');
  });
}

/** A tall grey PNG, standing in for a report page. */
function pagePng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), data.length + 8); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8;
  const rows = Buffer.alloc((width + 1) * height, 200);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0; // each row starts with its filter, none
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

test('STORY-114 AC9 the report picture arrives after the message: the message is still on screen (web)', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const p = latest();
  await db().exec(`update public.lab_values set bbox = '{0.1,0.1,0.4,0.9}', page_no = 1 where id = '${p.id}'`);
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/functions/v1/sign-download', async (route) => { await held; await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${baseURL}/stub-page.png` }) }); });
  await page.route('**/stub-page.png', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: pagePng(600, 800) }));
  await openChart(page);
  await openDetails(page, p.id);
  await T(page, `trend-change-${p.id}`).click();
  await toReason(page, '87');
  await T(page, 'reason-option-read_wrong').click();
  await page.route('**/rest/v1/rpc/correct_reading', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"not_allowed"}' }));
  await T(page, 'reason-save').click();
  await expect(T(page, 'reason-refused')).toBeInViewport({ ratio: 1 });
  release();
  await expect(T(page, 'value-crop').locator('img')).toBeVisible();
  await page.waitForTimeout(500); // the picture opens at its reading size a frame after it is drawn
  await expect(T(page, 'reason-refused'), 'still inside the window').toBeInViewport({ ratio: 1, timeout: 1000 });
});

test('STORY-114 AC4 after a conflict, "Next" with an empty value shows what is wrong now, also at 200% text; the reasons keep their words whole at 320 px in Calm (web)', async ({ page }) => {
  await db().exec(chooseLookSql(w.mainUserId, 'calm'));
  await resize(page, { width: 320, height: 568 });
  await openChart(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
  const p = latest();
  await T(page, 'trend-list-toggle-1').click();
  await T(page, `trend-row-change-${p.id}`).click();
  await toReason(page, '87');
  // "Something" is on one line
  const lines = await T(page, 'reason-option-other').evaluate((el) => {
    const node = document.createTreeWalker(el.querySelector('.radio-text')!, NodeFilter.SHOW_TEXT).nextNode() as Text;
    const range = document.createRange(); range.setStart(node, 0); range.setEnd(node, node.data.indexOf(' '));
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines, '"Something" is not split').toBe(1);
  await T(page, 'reason-option-read_wrong').click();
  await db().exec(`update public.lab_values set value_original = '91', value_normalised = 91, version = version + 1 where id = '${p.id}'`);
  await T(page, 'reason-save').click();
  await expect(T(page, 'reason-conflict')).toBeInViewport({ ratio: 0.9 });
  await T(page, 'correct-field').fill('');
  await T(page, 'correct-next').click();
  await expect(T(page, 'correct-field-error')).toBeVisible();
  await expect(T(page, 'correct-field-error'), 'the new error is inside the window').toBeInViewport({ ratio: 1, timeout: 1000 });
});
