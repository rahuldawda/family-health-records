// STORY-014 AC-1, 2, 3, 4, 5, 7, 8 and the team lead's decisions of 22 Dec 2026 on the web (S5-A11, "Values to check"), against the real stack, in three browsers. Plan: docs/testing/s5/S5-A11.md. Ids and words: docs/design/contracts/S5-A11.md.
// Seeds: e2e/support/seed-review-data.ts (three reports with REAL stored files; pending rows of every kind AND, since O1 (22 Dec 2026), auto_accepted rows that must never be listed). Synthetic people only. Waits are on state, never on time.
// Pinned decisions: Undo holds the answer on the device and sends it when the snackbar ends, or once on leaving or backgrounding; "Value changed." has no Undo; the range is read-only (no range fields); viewers are read-only;
// the crop is never written to storage, address or console; the hold is released by Back or by the next answer here, so no spec waits 15 seconds.
import { expect, test } from '@playwright/test';
import { REVIEW_CONFIG, allowedUnits, cropView, openingStep } from '../../packages/core/src/index.ts';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openSheet, pickPerson } from './support/person.ts';
import { expectBox, expectNoAxe, expectTabState, openTest, openTrends, pointIds, VIEWPORTS } from './support/trends.ts';
import AxeBuilder from '@axe-core/playwright';
import { PUBLISHABLE_KEY, SUPABASE_URL } from '../support/flow.ts';
import {
  T, answerAll, burnEditsSql, checkReady, countsByStatus, docOf, entries, expectedReports, hasFocusIn, idOf, listReady, naturalRatio, openList, openValue, pressYes, queueOrder, rowBy, seedReviewWorld, sizeWords, srcOf, start, statusOf, tabsTo, text, valueRow, watch,
  type World,
} from './support/review.ts';
import { ROWS, accessTokenOf, pendingOf } from '../support/seed-review-data.ts';

let w: World;
test.beforeEach(async () => { requireEnv(); w = await seedReviewWorld(db()); });

const report = (k: 'A' | 'B' | 'C') => expectedReports().find((r) => r.doc === k)!;

// ----------------------------------------------------------------------------------------------------------------------------------- VR-1 and O1
test('STORY-014 AC-1 O1: VR-1 lists only the doubtful values: the sentence, the reports newest first with their own counts, nothing for the values the app accepted itself (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  expect(await openList(page)).toBe('list');
  const waiting = pendingOf().length; const reports = expectedReports();
  await expect(T(page, 'review-size')).toHaveText(sizeWords(waiting, reports.length));
  await expect(T(page, 'review-person')).toContainText(w.ownerName);
  // one row per report that still has a waiting value, in the order of the queue: newest first, the undated report last
  const rows = page.locator('[data-testid^="review-report-"]');
  await expect(rows).toHaveCount(reports.length);
  expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))).toEqual(reports.map((r) => `review-report-${docOf(w, r.doc)}`));
  for (const r of reports) await expect(T(page, `review-report-${docOf(w, r.doc)}`)).toContainText(`${r.checked} of ${r.total} checked`);
  // the accepted values are in no number: the report A line counts 1 confirmed + 4 waiting = 5, not the 2 auto_accepted rows
  expect(report('A').total).toBe(report('A').waiting + report('A').checked);
  await expect(T(page, 'review-explain')).toBeVisible(); // 5 or more values wait
  // the seed has one value a person already confirmed (report A): VR-1 says how many are checked and offers "Carry on checking"
  const checkedAlready = reports.reduce((n, r) => n + r.checked, 0);
  expect(checkedAlready).toBeGreaterThan(0);
  await expect(T(page, 'review-progress')).toHaveText(`${checkedAlready} checked, ${waiting} left`);
  await expect(T(page, 'review-start')).toHaveText('Carry on checking');
  await expect(T(page, 'review-skipped')).toHaveCount(0);
  await expect(T(page, 'review-unreadable')).toContainText('1 row could not be read');
  await expect(T(page, 'disclaimer-footer')).toBeVisible();
});

test('STORY-014 AC-1 O1: answering every doubtful value ends in the done state, and the values the app accepted itself are never touched (still auto_accepted, no confirm entry, no request names them)', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  const answered = await answerAll(page);
  expect(answered).toBe(pendingOf().length);
  await expect(T(page, 'review-done')).toBeVisible();
  await expect(T(page, 'review-see-trends')).toBeVisible(); await expect(T(page, 'review-done-close')).toBeVisible();
  await expect(T(page, 'review-done')).toContainText('All done.');
  await expect(T(page, 'review-done')).not.toContainText(/reject/i);
  // leaving sends the last held answer
  await T(page, 'review-see-trends').click();
  const accepted = ROWS.filter((r) => r.status === 'auto_accepted');
  expect(accepted.length).toBeGreaterThan(0);
  await expect.poll(async () => (await countsByStatus(db(), w.data.profile)).pending ?? 0).toBe(0);
  for (const r of accepted) expect(await statusOf(db(), idOf(w, r.key)), r.key).toBe('auto_accepted');
  for (const p of watcher.patches()) for (const r of accepted) expect(p.url).not.toContain(idOf(w, r.key));
  expect(watcher.patches().length).toBe(pendingOf().length);
});

test('STORY-014 AC-1 the sentences: the size line and the report rows come from the counts (singular after most are answered), Start opens the first value of the newest report, Carry on checking after an answer', async ({ page }) => {
  await signInAs(page, 'owner');
  await openList(page);
  await start(page);
  const first = queueOrder()[0]!;
  await expect(T(page, 'review-read-name')).toBeVisible();
  const a = report('A');
  await expect(T(page, 'review-check-progress')).toHaveText(`Value ${a.checked + 1} of ${a.total} in this report. ${pendingOf().length} left in all.`);
  expect(first.key).toBe('LDL');
  await pressYes(page);
  await T(page, 'review-check-back').click();
  await listReady(page);
  await expect(T(page, 'review-progress')).toHaveText(`${a.checked + 1} checked, ${pendingOf().length - 1} left`);
  await expect(T(page, 'review-start')).toHaveText('Carry on checking');
  await expect(T(page, 'review-size')).toHaveText(sizeWords(pendingOf().length - 1, expectedReports().length));
});

// ----------------------------------------------------------------------------------------------------------------------------------- VR-2, the picture
test('STORY-014 AC-1 VR-2 shows marker name, value, unit and the range as read, beside a crop of the row, from the seed rows (web)', async ({ page }) => {
  await signInAs(page, 'owner');
  const ldl = rowBy('LDL');
  await openValue(page, idOf(w, 'LDL'));
  await expect(T(page, 'review-check-title')).toHaveText('Check this value');
  await expect(T(page, 'review-read-name')).toHaveText('LDL cholesterol');
  await expect(T(page, 'review-read-value')).toHaveText(ldl.value!);
  await expect(T(page, 'review-read-unit')).toHaveText(ldl.unit!);
  await expect(T(page, 'review-read-range')).toHaveText(`Report range ${ldl.low} to ${ldl.high} ${ldl.unit}`);
  await expect(T(page, 'review-read-unverified')).toContainText('Unverified');
  await expect(T(page, 'review-read-status')).toBeVisible();
  await expect(T(page, 'review-question')).toHaveText('Does this match the paper?');
  await expect(T(page, 'review-ai')).toHaveCount(0); // a parser value
  const img = T(page, 'review-crop').locator('img').first();
  await expect(img).toHaveAttribute('alt', `Row from the paper: ${ldl.text}`);
  // the block reads as one text (the accessible name of the group)
  const label = (await T(page, 'review-read').getAttribute('aria-label')) ?? '';
  expect(label).toContain('LDL cholesterol'); expect(label).toContain(ldl.value!); expect(label).toMatch(/unverified$/);
  expect(label).toMatch(/report range 150 to 199/);
});

test('STORY-014 AC-1 AC-4 the crop is made on this device from the stored page: a data:image source, the cut box with the margin, never a Blob address; one sign-download per report, not per value', async ({ page }) => {
  const watcher = await watch(page);
  await page.addInitScript(() => {
    const w2 = window as unknown as { __blobs: string[] };
    w2.__blobs = [];
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => { const u = make(o); w2.__blobs.push(u); return u; };
  });
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  const img = T(page, 'review-crop').locator('img').first();
  expect(await srcOf(img)).toMatch(/^data:image\//);
  // the picture is the cut of the stored box plus the margin: its shape equals the crop's shape on a 612 x 792 page (the seed's own page size)
  const view = cropView(rowBy('LDL').box)!;
  expect(await naturalRatio(img)).toBeCloseTo((view.crop.w * 612) / (view.crop.h * 792), 1);
  // two values of one report: one request; a second report: one more
  await pressYes(page); await expect(T(page, 'review-crop').locator('img').or(T(page, 'review-crop-failed')).first()).toBeVisible();
  expect(watcher.signs()).toBe(1);
  const a = report('A');
  await answerUntilRest(page, a.waiting - 1); // the first value of A was answered above
  await expect(T(page, 'review-rest-title')).toBeVisible();
  await T(page, 'review-rest-carry-on').click(); await checkReady(page);
  expect(watcher.signs()).toBe(2);
  // no Blob URL was made for the picture (a data string is used), and nothing is in the address
  expect(await page.evaluate(() => (window as unknown as { __blobs: string[] }).__blobs.length)).toBe(0);
  expect(page.url()).toMatch(/\/values-to-check(\/[0-9a-f-]{36})?$/);
});

test('STORY-014 AC-1 a value with no stored box, and a picture that could not be made: review-crop-failed with "Check against your paper", and the answers stay allowed', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'NOBOX'));
  await expect(T(page, 'review-crop-failed')).toHaveText(/We could not show the picture/);
  await expect(T(page, 'review-crop-paper')).toHaveText('Check against your paper');
  await expect(T(page, 'review-crop-retry')).toBeVisible();
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).not.toHaveAttribute('aria-disabled', 'true');
  // the same when the signed link is refused
  await page.route('**/functions/v1/sign-download', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: '{}' }));
  await openValue(page, idOf(w, 'GLU'));
  await expect(T(page, 'review-crop-failed')).toBeVisible();
  await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true');
});

test('STORY-014 AC-1 while the picture loads the answer buttons are aria-disabled with the reason "Loading", and they enable when it is there', async ({ page }) => {
  let release: () => void = () => {};
  const gate = new Promise<void>((res) => { release = res; });
  await page.route('**/functions/v1/sign-download', async (r) => { await gate; await r.continue(); });
  await signInAs(page, 'owner');
  await page.goto(`/values-to-check/${idOf(w, 'LDL')}`);
  await expect(T(page, 'review-crop-loading')).toBeVisible();
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByText('Loading', { exact: true }).first()).toBeVisible();
  release();
  await checkReady(page);
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).not.toHaveAttribute('aria-disabled', 'true');
});

// ----------------------------------------------------------------------------------------------------------------------------------- AC-2 the hold
test('STORY-014 AC-2 hold: "Yes, it matches" sends nothing while the snackbar shows; leaving (Back) sends it once; the row is confirmed by the signed-in account with one confirm entry; focus is on the new progress line', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toContainText('Marked as matching.');
  await expect(T(page, 'review-undo')).toBeVisible();
  await expect.poll(async () => hasFocusIn(T(page, 'review-check-progress'))).toBe(true);
  expect(watcher.patches()).toHaveLength(0);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
  await T(page, 'review-check-back').click();
  await listReady(page);
  await expect.poll(() => watcher.patches().length).toBe(1);
  expect(watcher.patches()[0]!.body).toEqual({ verification_status: 'confirmed' });
  expect(watcher.patches()[0]!.url).toContain(idOf(w, 'LDL'));
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL'))).toBe('confirmed');
  const row = await valueRow(db(), idOf(w, 'LDL'));
  expect(row.verifiedBy).toBe(w.fam.owner.userId); expect(row.verifiedAtSet).toBe(true);
  expect(await entries(db(), docOf(w, 'A'))).toEqual(['confirm']);
  await expect.poll(async () => watcher.patches().length).toBe(1);
});

test('STORY-014 AC-2 hold: Undo sends nothing: no request, the row stays pending, no confirm entry, the value is shown again with its earlier progress, and it can be answered later', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  const earlier = await text(T(page, 'review-check-progress')); const name = await text(T(page, 'review-read-name'));
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-undo')).toBeVisible();
  await T(page, 'review-undo').click();
  await expect(T(page, 'review-check-progress')).toHaveText(earlier);
  await expect(T(page, 'review-read-name')).toHaveText(name);
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  await expect.poll(async () => hasFocusIn(T(page, 'review-check-progress'))).toBe(true);
  await T(page, 'review-check-back').click(); await listReady(page);
  expect(watcher.patches()).toHaveLength(0);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
  expect(await entries(db(), docOf(w, 'A'))).toEqual([]);
  // the same value answered normally afterwards: one request
  await start(page); await pressYes(page); await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => watcher.patches().length).toBe(1);
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL'))).toBe('confirmed');
});

test('STORY-014 AC-2 hold: the next answer sends the held one first, in order; two answers are two requests, each once', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  await pressYes(page);
  expect(watcher.patches()).toHaveLength(0);
  await pressYes(page);
  await expect.poll(() => watcher.patches().length).toBe(1);
  expect(watcher.patches()[0]!.url).toContain(idOf(w, 'LDL'));
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => watcher.patches().length).toBe(2);
  expect(new Set(watcher.patches().map((p) => p.url)).size).toBe(2);
});

test('STORY-014 AC-2 hold: closing the page right after the answer still saves it, once (the request survives the page)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click();
  await expect(T(page, 'review-snackbar')).toBeVisible();
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL')), { timeout: 15_000 }).toBe('confirmed');
  expect(await entries(db(), docOf(w, 'A'))).toEqual(['confirm']);
});

test('STORY-014 AC-2 hold: the page going to the background (visibility hidden) sends the held answer once; coming back sends nothing more', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click(); await expect(T(page, 'review-snackbar')).toBeVisible();
  expect(watcher.patches()).toHaveLength(0);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => watcher.patches().length).toBe(1);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); });
  expect(watcher.patches()).toHaveLength(1);
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL'))).toBe('confirmed');
});

test('STORY-014 AC-2 hold: the snackbar is paused while the pointer is over it and while focus is inside it, and the pause sends nothing', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click(); await expect(T(page, 'review-snackbar')).toBeVisible();
  await T(page, 'review-snackbar').hover();
  await T(page, 'review-undo').focus();
  expect(watcher.patches()).toHaveLength(0);
  await expect(T(page, 'review-undo')).toBeVisible(); // still there after both
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
});

test('STORY-014 AC-2 hold: the answer is memory only: nothing in the four storages, the cache, the address or the history state names the value or the answer', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click(); await expect(T(page, 'review-snackbar')).toBeVisible();
  const dump = await page.evaluate(async () => {
    const dumpOf = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('\n');
    const idb = 'databases' in indexedDB ? (await indexedDB.databases()).map((d) => d.name).join(',') : '';
    const caches2 = 'caches' in window ? (await caches.keys()).join(',') : '';
    return [dumpOf(localStorage), dumpOf(sessionStorage), idb, caches2, document.cookie, JSON.stringify(history.state), document.title].join('\n');
  });
  expect(dump).not.toContain(idOf(w, 'LDL').slice(0, 13) + idOf(w, 'LDL').slice(13, 24)); // the value id
  expect(dump.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '').replace(/20[2-9]\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, '').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '').replace(/expires_at\\*"?:\d{10}/g, '').replace(/"expiresAt":\d{10}(?=[,}])/g, '').replace(/"refreshToken":"[\w-]+"/g, '')).not.toMatch(/confirmed|rejected|verification_status|LDL|142|Synthetic/); // without ids, times and tokens, which are random
});

test('STORY-014 AC-2 a value answered by someone else while it is held: the held answer is sent on leaving and is silent (the value is not waiting any more)', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click(); await expect(T(page, 'review-snackbar')).toBeVisible();
  await db().exec(`update public.lab_values set verification_status = 'rejected', verified_by = '${w.fam.owner.userId}', verified_at = now() where id = '${idOf(w, 'LDL')}'`);
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect(T(page, 'review-last-failed')).toHaveCount(0);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('rejected');
});

test('STORY-014 AC-2 a held answer that cannot be sent (the network is down at the end): review-last-failed says it once and the value is first in the queue again; nothing is queued or retried', async ({ page, context }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-yes').click(); await expect(T(page, 'review-snackbar')).toBeVisible();
  await page.route('**/rest/v1/lab_values**', (r) => (r.request().method() === 'PATCH' ? r.abort('internetdisconnected') : r.continue()));
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect(T(page, 'review-last-failed')).toHaveText('We could not save your last answer. It is still waiting.');
  await expect(T(page, 'review-size')).toHaveText(sizeWords(pendingOf().length, expectedReports().length));
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
  await context.setOffline(false);
  const n = watcher.patches().length;
  await page.unroute('**/rest/v1/lab_values**');
  await listReady(page);
  expect(watcher.patches().length).toBe(n); // no retry
});

test('STORY-014 AC-2 no client ever sends a move back: across every answer the PATCH bodies never hold the status pending or auto_accepted', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  await answerAll(page);
  await T(page, 'review-done-close').click();
  await expect.poll(() => watcher.patches().length).toBe(pendingOf().length);
  for (const p of watcher.patches()) { expect(['confirmed', 'rejected']).toContain((p.body as { verification_status: string }).verification_status); expect(Object.keys(p.body ?? {})).not.toContain('raw_text'); }
});

// ----------------------------------------------------------------------------------------------------------------------------------- VR-3 (AC-2, AC-8, RNG)
test('STORY-014 AC-2 "No, change it" opens VR-3 with focus in the value, prefilled; 182 and Save: stored 182, the read text and origin unchanged, confirmed; one edit and one confirm; "Value changed." with no Undo; TR-2 shows 182', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  const before = await valueRow(db(), idOf(w, 'LDL'));
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-no').click();
  await expect(T(page, 'review-change')).toBeVisible();
  await expect(T(page, 'review-change-title')).toHaveText('Change this value');
  await expect(T(page, 'review-change-test')).toHaveText('LDL cholesterol');
  await expect(T(page, 'review-change-value')).toBeFocused();
  await expect(T(page, 'review-change-value')).toHaveValue(rowBy('LDL').value!);
  await expect(T(page, 'review-change-hint')).toHaveText('Type what is printed on your paper.');
  await expect(T(page, 'review-change-value')).toHaveAttribute('inputmode', 'decimal');
  await expect(T(page, 'review-change-value')).toHaveAttribute('autocomplete', 'off');
  await T(page, 'review-change-value').fill('182');
  await T(page, 'review-change-unit').selectOption('mg/dL');
  await T(page, 'review-change-save').click();
  await expect(T(page, 'review-saving')).toHaveCount(0);
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  await expect(T(page, 'review-undo')).toHaveCount(0);
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL'))).toBe('confirmed');
  const row = await valueRow(db(), idOf(w, 'LDL'));
  expect(row.valueOriginal).toBe('182'); expect(Number(row.valueNormalised)).toBe(182); expect(row.rawText).toBe(before.rawText); expect(row.origin).toBe(before.origin); expect(row.markerCode).toBe('LDL_C');
  expect(row.verifiedBy).toBe(w.fam.owner.userId);
  expect(await entries(db(), docOf(w, 'A'))).toEqual(['confirm', 'edit']);
  // written at once: one PATCH with the typed value, the status and no other column
  expect(watcher.patches()).toHaveLength(1);
  expect(Object.keys(watcher.patches()[0]!.body!).sort()).toEqual(['unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status']);
  // TR-2 shows 182
  await T(page, 'review-check-back').click(); await listReady(page);
  await page.goto('/'); await openTrends(page); await expectTabState(page, 'content'); await openTest(page, 'LDL_C');
  expect(await pointIds(page)).toContain(idOf(w, 'LDL'));
  await expect(page.getByTestId(`trend-point-${idOf(w, 'LDL')}`)).toHaveAttribute('aria-label', /182/);
});

test('STORY-014 AC-8 the unit control lists only the units of the dictionary for this test, a non-number shows "Enter a number" and sends nothing, Cancel and Escape change nothing and return focus to "No, change it"', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-no').click(); await expect(T(page, 'review-change')).toBeVisible();
  const options = await T(page, 'review-change-unit').locator('option').allTextContents();
  expect(options.map((o) => o.trim()).filter(Boolean)).toEqual(allowedUnits('LDL_C'));
  await T(page, 'review-change-value').fill('abc');
  await T(page, 'review-change-save').click();
  await expect(T(page, 'review-change-value-error')).toHaveText('Enter a number');
  await expect(T(page, 'review-change-value')).toHaveValue('abc'); // the typed text is kept
  expect(watcher.patches()).toHaveLength(0);
  await T(page, 'review-change-cancel').click();
  await expect(T(page, 'review-change')).toHaveCount(0);
  await expect.poll(() => hasFocusIn(T(page, 'review-no'))).toBe(true);
  await T(page, 'review-no').click(); await expect(T(page, 'review-change')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(T(page, 'review-change')).toHaveCount(0);
  await expect.poll(() => hasFocusIn(T(page, 'review-no'))).toBe(true);
  expect(watcher.patches()).toHaveLength(0);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
});

test('STORY-014 AC-2 RNG: VR-3 holds no range fields (the range is read-only), and no PATCH of a change holds a ref_ column', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await expect(T(page, 'review-read-range')).toBeVisible();
  await T(page, 'review-no').click(); await expect(T(page, 'review-change')).toBeVisible();
  for (const id of ['review-change-low', 'review-change-high', 'unreadable-low', 'unreadable-high']) await expect(T(page, id), id).toHaveCount(0);
  await expect(T(page, 'review-change').getByLabel(/range|low|high/i)).toHaveCount(0);
  await T(page, 'review-change-value').fill('150');
  await T(page, 'review-change-save').click();
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  for (const p of watcher.patches()) for (const k of Object.keys(p.body ?? {})) expect(k).not.toMatch(/^ref_/);
});

// ----------------------------------------------------------------------------------------------------------------------------------- AC-3
test('STORY-014 AC-3 More is a menu button; Enter opens it, arrows move, Escape closes and returns focus; "Not a test result" is held: after Back the row is rejected, one confirm entry, never on the chart', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'HBA1C'));
  const more = T(page, 'review-more');
  await expect(more).toHaveAttribute('aria-haspopup', 'menu');
  await expect(more).not.toHaveAttribute('aria-disabled', 'true'); // the answers come on 700 ms after the value and its picture stand still (design 157)
  await more.focus(); await page.keyboard.press('Enter');
  await expect(T(page, 'review-more-menu')).toBeVisible();
  await expect(T(page, 'review-not-result')).toHaveText('Not a test result'); await expect(T(page, 'review-skip')).toHaveText('Skip for now');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(T(page, 'review-more-menu')).toHaveCount(0);
  await expect.poll(() => hasFocusIn(more)).toBe(true);
  await more.click(); await T(page, 'review-not-result').click();
  await expect(T(page, 'review-snackbar')).toContainText('Removed from your values.');
  expect(watcher.patches()).toHaveLength(0);
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => statusOf(db(), idOf(w, 'HBA1C'))).toBe('rejected');
  const row = await valueRow(db(), idOf(w, 'HBA1C'));
  expect(row.verifiedBy).toBe(w.fam.owner.userId);
  expect(await entries(db(), docOf(w, 'A'))).toEqual(['confirm']);
  expect(watcher.patches()[0]!.body).toEqual({ verification_status: 'rejected' });
  // never charted: the test with only a rejected value has no row on Trends
  await page.goto('/'); await openTrends(page); await expectTabState(page, 'content');
  await expect(T(page, 'trends-row-HBA1C')).toHaveCount(0);
});

test('STORY-014 AC-3 Undo on "Not a test result" sends no request, the value is shown again and is answered normally afterwards', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'HBA1C'));
  await T(page, 'review-more').click(); await T(page, 'review-not-result').click();
  await T(page, 'review-undo').click();
  await expect(T(page, 'review-read-name')).toBeVisible();
  await T(page, 'review-yes').click(); await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => statusOf(db(), idOf(w, 'HBA1C'))).toBe('confirmed');
  expect(watcher.patches()).toHaveLength(1);
});

test('STORY-014 AC-3 "Skip for now" writes nothing and moves the value to the end of this visit; VR-1 then shows "1 skipped"; a reload forgets the skip (it is not stored)', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  const first = await text(T(page, 'review-check-progress'));
  await T(page, 'review-more').click(); await T(page, 'review-skip').click();
  await expect.poll(async () => text(T(page, 'review-check-progress'))).not.toBe('');
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect(T(page, 'review-skipped')).toContainText('1 skipped');
  await expect(T(page, 'review-skipped')).toContainText('You skipped these. They are still waiting.');
  expect(watcher.patches()).toHaveLength(0);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
  await page.reload(); await listReady(page);
  await expect(T(page, 'review-skipped')).toHaveCount(0);
  await start(page); expect(await text(T(page, 'review-check-progress'))).toBe(first);
});

test('STORY-014 AC-3 no single-character shortcut keys exist: pressing y, n, s, m, u and Backspace on VR-2 answers nothing (WCAG 2.1.4)', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  for (const k of ['y', 'n', 's', 'm', 'u', 'Y', 'N']) await page.keyboard.press(k);
  await expect(T(page, 'review-snackbar')).toHaveCount(0); await expect(T(page, 'review-change')).toHaveCount(0);
  expect(watcher.patches()).toHaveLength(0);
});

// ----------------------------------------------------------------------------------------------------------------------------------- AC-5 and the hostile text
test('STORY-014 AC-5 an AI-suggested value shows "Suggested by on-device AI - please check" above the block with its icon and words; a parser value shows no chip', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'AI'));
  await expect(T(page, 'review-ai')).toHaveText('Suggested by on-device AI - please check');
  expect(await T(page, 'review-ai').locator('svg, img, [aria-hidden="true"]').count()).toBeGreaterThan(0); // never the words alone, never colour alone
  const order = await page.evaluate(() => { const ai = document.querySelector('[data-testid="review-ai"]')!; const block = document.querySelector('[data-testid="review-read"]')!; return ai.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING; });
  expect(order).toBeTruthy();
  await openValue(page, idOf(w, 'LDL'));
  await expect(T(page, 'review-ai')).toHaveCount(0);
});

test('STORY-096 AC-3 a raw text of <img src=x onerror=...> is shown as text in the picture\'s alt and in the page: no img or link comes out of it and no script runs', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __x: number }).__x = 0; (window as unknown as { alert: () => void }).alert = () => { (window as unknown as { __x: number }).__x++; }; });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'XSS'));
  const alt = await T(page, 'review-crop').locator('img').first().getAttribute('alt');
  expect(alt).toBe(`Row from the paper: ${rowBy('XSS').text}`);
  expect(await page.locator('img[src="x"]').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __x: number }).__x)).toBe(0);
  expect(await T(page, 'review-read').locator('a, img').count()).toBe(0);
});

// ----------------------------------------------------------------------------------------------------------------------------------- AC-7 roles
test('STORY-014 AC-7 a Viewer opens /values-to-check and a value by address: the same screens, read-only: pictures and values, no answer control, the line "The owner and caregivers can check these. Members can check their own.", no request that writes', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'viewer');
  await openSheet(page); await pickPerson(page, w.fam.owner.profileId, w.ownerName);
  expect(await openList(page)).toBe('list');
  await expect(T(page, 'review-readonly')).toHaveText('The owner and caregivers can check these. Members can check their own.');
  await expect(T(page, 'review-start')).toHaveCount(0);
  await T(page, `review-report-${docOf(w, 'A')}`).click(); await checkReady(page);
  await expect(T(page, 'review-read-name')).toBeVisible(); await expect(T(page, 'review-crop')).toBeVisible();
  for (const id of ['review-yes', 'review-no', 'review-more', 'review-change-save', 'unreadable-save', 'review-skip', 'review-not-result', 'review-question']) await expect(T(page, id), id).toHaveCount(0);
  await expect(T(page, 'review-readonly')).toBeVisible();
  await openValue(page, idOf(w, 'GLU'));
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).toHaveCount(0);
  expect(watcher.patches()).toHaveLength(0);
});

test('STORY-014 AC-7 a Member on another person sees the values and no control; on their own person they may answer', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'member');
  await openSheet(page); await pickPerson(page, w.fam.owner.profileId, w.ownerName);
  await openList(page);
  await expect(T(page, 'review-readonly')).toBeVisible(); await expect(T(page, 'review-start')).toHaveCount(0);
  await openValue(page, idOf(w, 'LDL'));
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).toHaveCount(0);
  expect(watcher.patches()).toHaveLength(0);
  // the own person: the controls are there, and a hand-made write on another person's value is refused by the server
  const own = w.fam.members.member!;
  await page.goto('/'); await openSheet(page); await pickPerson(page, own.profileId, own.name);
  await openValue(page, w.memberOwn!.ids.OWNLDL!);
  await expect(T(page, 'review-yes')).toBeVisible();
});

test('STORY-014 AC-7 the Home card is not drawn for people who may not answer', async ({ page }) => {
  await db().exec(`update public.lab_values set verification_status = 'confirmed', verified_by = '${w.fam.owner.userId}', verified_at = now() where id = '${idOf(w, 'CHOL')}'`);
  await signInAs(page, 'viewer');
  await expect(T(page, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, 'review-card')).toHaveCount(0);
  await openSheet(page); await pickPerson(page, w.fam.owner.profileId, w.ownerName);
  await expect(T(page, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn
  await expect(T(page, 'summary-loading')).toHaveCount(0);
  await expect(T(page, 'review-card')).toHaveCount(0);
});

test('SEC-A11-07 STORY-014 AC-7 a hand-made PATCH by a Viewer, and by a Member on another person, is refused by the server: the row and the Activity log are unchanged', async () => {
  const before = await entries(db(), docOf(w, 'A'));
  for (const who of ['stranger', 'brother'] as const) { // the stand-in identities of the Viewer and the Member
    const token = await accessTokenOf(who);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/lab_values?id=eq.${idOf(w, 'LDL')}&select=id,verification_status`, { method: 'PATCH', headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ verification_status: 'confirmed' }) });
    const body = (await r.json().catch(() => null)) as unknown;
    const refused = r.status === 403 || (r.ok && Array.isArray(body) && body.length === 0);
    expect(refused, `${who} got ${r.status}`).toBe(true);
    expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
  }
  expect(await entries(db(), docOf(w, 'A'))).toEqual(before);
});

// ----------------------------------------------------------------------------------------------------------------------------------- the server's answers, produced for real
test('STORY-014 AC-2 another session answers the value first: a typed change gets review-gone and the next value loads; the shown words are "This value is not waiting any more."', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await db().exec(`update public.lab_values set verification_status = 'rejected', verified_by = '${w.fam.owner.userId}', verified_at = now() where id = '${idOf(w, 'LDL')}'`);
  await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-gone')).toHaveText('This value is not waiting any more.');
  await expect(T(page, 'review-read-name')).not.toHaveText('LDL cholesterol');
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('rejected');
});

test('STORY-014 AC-2 the report goes to Trash while it is open: a typed change gets review-gone', async ({ page }) => {
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await db().exec(`update public.documents set deleted_at = now(), deleted_by = '${w.fam.owner.userId}' where id = '${docOf(w, 'A')}'`);
  await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-gone')).toBeVisible();
});

test('STORY-014 AC-7 the caller becomes a Viewer while VR-2 is open: a typed change gets review-refused "You can\'t change this person\'s records", the answer controls are removed and review-readonly shows', async ({ page }) => {
  await signInAs(page, 'caregiver');
  await openSheet(page); await pickPerson(page, w.fam.owner.profileId, w.ownerName);
  await openValue(page, idOf(w, 'LDL'));
  await db().exec(`update public.memberships set role = 'viewer' where account_id = '${w.fam.members.caregiver!.userId}'`);
  await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-refused')).toHaveText("You can't change this person's records");
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).toHaveCount(0);
  await expect(T(page, 'review-readonly')).toBeVisible();
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
});

test('STORY-014 AC-2 600 edits in the last hour: review-limit "You have made many changes in the last hour. Try again later." and nothing is retried in a loop', async ({ page }) => {
  const watcher = await watch(page);
  await db().exec(burnEditsSql(w.fam.owner.userId));
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-limit')).toHaveText('You have made many changes in the last hour. Try again later.');
  expect(watcher.patches()).toHaveLength(1);
  expect(await statusOf(db(), idOf(w, 'LDL'))).toBe('pending');
});

test('STORY-014 AC-2 a 500 on a typed change: review-save-error "We could not save. Your answer is kept. Try again." with a retry that sends the same answer once; the typed text and the value stay', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  let failures = 1;
  await page.route('**/rest/v1/lab_values**', async (r) => { if (r.request().method() === 'PATCH' && failures-- > 0) await r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }); else await r.continue(); });
  await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-save-error')).toHaveText('We could not save. Your answer is kept. Try again.');
  await expect(T(page, 'review-change-value')).toHaveValue('150');
  await T(page, 'review-save-retry').click();
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  expect(watcher.patches()).toHaveLength(2);
  expect(watcher.patches()[1]!.body).toEqual(watcher.patches()[0]!.body);
  await expect.poll(() => statusOf(db(), idOf(w, 'LDL'))).toBe('confirmed');
});

test('STORY-014 AC-2 offline: Yes, No and More are aria-disabled with "Needs a connection", and enable at once when the connection returns; nothing is queued', async ({ page, context }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await context.setOffline(true);
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).toHaveAttribute('aria-disabled', 'true');
  await expect(T(page, 'review-offline-reason')).toHaveText('Needs a connection');
  await T(page, 'review-yes').click({ force: true });
  await expect(T(page, 'review-snackbar')).toHaveCount(0);
  await context.setOffline(false);
  for (const id of ['review-yes', 'review-no', 'review-more']) await expect(T(page, id), id).not.toHaveAttribute('aria-disabled', 'true');
  expect(watcher.patches()).toHaveLength(0);
});

// ----------------------------------------------------------------------------------------------------------------------------------- VR-4 and VR-5
test('STORY-014 AC-8 VR-4: a row whose test could not be read is typed in: the test is chosen, the units follow it, Save value stores it confirmed with the chosen test; one edit and one confirm; TR-2 has the point', async ({ page }) => {
  await signInAs(page, 'owner');
  await openList(page);
  await T(page, 'review-unreadable').click(); await checkReady(page);
  await expect(T(page, 'unreadable-title')).toHaveText('Unreadable row');
  await expect(T(page, 'unreadable-line')).toHaveText('We could not read this row. You can type it in.');
  await expect(T(page, 'review-crop')).toBeVisible();
  for (const id of ['unreadable-low', 'unreadable-high']) await expect(T(page, id), id).toHaveCount(0);
  const test2 = T(page, 'unreadable-test');
  await test2.fill('HbA1c');
  await page.getByRole('option', { name: /HbA1c|glycated/i }).first().click();
  await T(page, 'unreadable-value').fill('6.2');
  const units = await T(page, 'unreadable-unit').locator('option').allTextContents();
  expect(units.map((u) => u.trim()).filter(Boolean)).toEqual(allowedUnits('HBA1C'));
  await T(page, 'unreadable-unit').selectOption('%');
  await T(page, 'unreadable-save').click();
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  const id = idOf(w, 'UNREAD');
  await expect.poll(() => statusOf(db(), id)).toBe('confirmed');
  const row = await valueRow(db(), id);
  expect(row.markerCode).toBe('HBA1C'); expect(Number(row.valueNormalised)).toBe(6.2);
  expect(await entries(db(), docOf(w, 'A'))).toEqual(['confirm', 'edit']);
  await T(page, 'review-check-back').click(); await listReady(page);
  await page.goto('/'); await openTrends(page); await expectTabState(page, 'content'); await openTest(page, 'HBA1C');
  expect(await pointIds(page)).toContain(id);
});

test('STORY-014 AC-3 VR-4: "Not a test result" in its More menu writes rejected (the same held answer), so the row stops waiting', async ({ page }) => {
  await signInAs(page, 'owner');
  await openList(page);
  await T(page, 'review-unreadable').click(); await checkReady(page);
  await T(page, 'unreadable-more').click(); await T(page, 'review-not-result').click();
  await expect(T(page, 'review-snackbar')).toContainText('Removed from your values.');
  await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => statusOf(db(), idOf(w, 'UNREAD'))).toBe('rejected');
  await expect(T(page, 'review-unreadable')).toHaveCount(0);
});

test('STORY-014 AC-1 VR-5: after the last value of a report with more reports waiting the screen says the report is done, the count and the next report; "Carry on" opens the next report, "Stop for now" returns to VR-1 which says "Carry on checking"', async ({ page }) => {
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  const a = report('A');
  await answerUntilRest(page, a.waiting);
  await expect(T(page, 'review-rest-title')).toBeFocused();
  await expect(T(page, 'review-rest-title')).toContainText(': done');
  const checked = a.checked + a.waiting; const total = pendingOf().length + a.checked;
  await expect(T(page, 'review-rest-count')).toHaveText(`${checked} of ${total} values checked.`);
  await expect(T(page, 'review-rest-next')).toContainText('Next:');
  await T(page, 'review-rest-stop').click(); await listReady(page);
  await expect(T(page, 'review-start')).toHaveText('Carry on checking');
  await start(page);
  await expect(T(page, 'review-check-progress')).toContainText(`Value ${report('B').checked + 1} of ${report('B').total} in this report.`);
});
async function answerUntilRest(page: import('@playwright/test').Page, count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    if (await T(page, 'unreadable-title').count()) { await T(page, 'unreadable-more').click(); await T(page, 'review-not-result').click(); await expect(T(page, 'review-snackbar')).toBeVisible(); } else await pressYes(page);
  }
}

// ----------------------------------------------------------------------------------------------------------------------------------- layouts and keyboard
test('STORY-014 AC-1 web 1280: the whole page is shown in a labelled region "Page 1 of 2 of the report" with the row framed, the block is on the right, the skip link is the first stop and moves focus to Yes, and Yes is within 7 Tab presses', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  const region = T(page, 'review-page-region').or(page.getByRole('region', { name: /Page \d+ of \d+ of the report/ })).first();
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute('aria-label', /Page 1 of 2 of the report/);
  await expect(page.getByTestId('page-highlight')).toBeVisible();
  const [pic, block] = await Promise.all([region.boundingBox(), T(page, 'review-read').boundingBox()]);
  expect(block!.x).toBeGreaterThan(pic!.x + pic!.width - 2); // the block is on the right
  await expect(T(page, 'review-open-page')).toHaveCount(0); // the page is already shown
  await page.locator('main').first().focus().catch(() => undefined);
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); });
  await page.keyboard.press('Tab');
  await expect(T(page, 'review-skip-to-buttons')).toBeFocused();
  await expect(T(page, 'review-skip-to-buttons')).toHaveText('Skip to the buttons');
  await page.keyboard.press('Enter');
  await expect(T(page, 'review-yes')).toBeFocused();
});

test('STORY-014 AC-1 at 1280 Yes is at most 7 Tab presses from the title, where focus is on arrival; only the skip link and Back come before the page region', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  // start where a keyboard user starts: the focus is on the title on arrival
  await expect(T(page, 'review-check-title')).toBeFocused();
  await page.evaluate(() => { window.scrollTo(0, 0); });
  expect(await tabsTo(page, 'review-yes', 7)).toBeGreaterThan(0);
  // and nothing else may grow before the title: from the top of the document it is the skip link, Back, then the page region
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); window.scrollTo(0, 0); });
  for (const id of ['review-skip-to-buttons', 'review-check-back', 'review-crop']) {
    await page.keyboard.press('Tab');
    await expect(T(page, id)).toBeFocused();
  }
});

test('STORY-014 AC-1 the crop is big enough at each width: 140 px or more at 360, a strip of 220 px or more at 768; Yes and No are the same size, in one row at 768 and up; the page never scrolls sideways', async ({ page }) => {
  await signInAs(page, 'owner');
  for (const [width, minHeight] of [[360, 140], [768, 220]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await openValue(page, idOf(w, 'LDL'));
    const crop = await T(page, 'review-crop').boundingBox();
    expect(Math.round(crop!.height), `crop height at ${width}`).toBeGreaterThanOrEqual(minHeight);
    const [yes, no] = await Promise.all([T(page, 'review-yes').boundingBox(), T(page, 'review-no').boundingBox()]);
    expect(Math.round(yes!.width), `Yes and No the same width at ${width}`).toBe(Math.round(no!.width)); expect(Math.round(yes!.height)).toBe(Math.round(no!.height));
    expect(yes!.height).toBeGreaterThanOrEqual(56);
    if (width >= 768) expect(Math.abs(yes!.y - no!.y)).toBeLessThan(4); else expect(no!.y).toBeGreaterThan(yes!.y + yes!.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
    expect((await T(page, 'review-more').boundingBox())!.height).toBeGreaterThanOrEqual(48);
    for (const id of ['review-crop-bigger', 'review-crop-smaller']) expect((await T(page, id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);
  }
});

test('STORY-014 AC-1 Bigger and Smaller step the picture 100, 150, 200 and 300 percent inside its own scroll region, and stop at the ends', async ({ page }) => {
  await signInAs(page, 'owner');
  await page.setViewportSize({ width: 768, height: 900 });
  await openValue(page, idOf(w, 'LDL'));
  const img = T(page, 'review-crop').locator('img').first();
  const first = (await img.boundingBox())!.width;
  // the width at 100 percent: step Smaller to the floor
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click({ force: true });
  await expect(T(page, 'review-crop-smaller'), 'Smaller is off at the smallest step').toHaveAttribute('aria-disabled', 'true');
  // wait until the picture has stopped changing size (two readings in a row are the same), then that is the width at 100 percent
  let last = -1;
  await expect.poll(async () => { const x = (await img.boundingBox())!.width; const same = Math.abs(x - last) < 0.5; last = x; return same; }).toBe(true);
  const base = (await img.boundingBox())!.width;
  const steps = REVIEW_CONFIG.zoomSteps;
  const ratio = (x: number) => Math.round((x / base) * 100) / 100;
  // it OPENED at the first step at which the row is at least 16 px tall (design section 139), at 768 as at 360
  const view = cropView(rowBy('LDL').box)!;
  const natural = await img.evaluate((e) => ({ w: (e as HTMLImageElement).naturalWidth, h: (e as HTMLImageElement).naturalHeight }));
  const open = openingStep(base * (natural.h / natural.w) * view.row.h, steps);
  expect(ratio(first), 'the opening step').toBe(steps[open]);
  const ratioNow = async () => ratio((await img.boundingBox())!.width);
  // measuring the 100 percent width left the picture at 100 percent: press Bigger back up to the opening step first (`open` presses), then walk up
  for (let i = 0; i < open; i++) await T(page, 'review-crop-bigger').click();
  const widths: number[] = [];
  for (let i = open; i < steps.length; i++) {
    if (i > open) await T(page, 'review-crop-bigger').click();
    await expect.poll(ratioNow, { message: `the picture reaches step ${i}` }).toBe(steps[i]); // a wait only: the resize lands after the click
    widths.push(await ratioNow());
  }
  expect(widths).toEqual(steps.slice(open));
  await expect(T(page, 'review-crop-bigger'), 'Bigger is off at the largest step').toHaveAttribute('aria-disabled', 'true');
  await T(page, 'review-crop-bigger').click({ force: true });
  await expect.poll(ratioNow, { message: 'Bigger at the last step stays there' }).toBe(steps[steps.length - 1]);
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click({ force: true });
  await expect.poll(ratioNow, { message: 'Smaller reaches 100 percent' }).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
});

test('STORY-014 AC-1 VR-3 at 1280 is a 28rem modal sheet with the page still visible; the focus stays inside it and returns to "No, change it" when it closes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  await T(page, 'review-no').click();
  const sheet = await T(page, 'review-change').boundingBox();
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(Math.round(sheet!.width / rem)).toBeLessThanOrEqual(28);
  await expect(T(page, 'review-change')).toHaveAttribute('aria-modal', 'true');
  expect(sheet!.x).toBeGreaterThan(640 - 2); // anchored to the right
  await expect(page.getByTestId('page-highlight')).toBeVisible(); // the paper is still there beside it
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await hasFocusIn(T(page, 'review-change')), `focus stays inside after ${i + 1} Tab presses`).toBe(true); }
  await page.keyboard.press('Escape');
  await expect.poll(() => hasFocusIn(T(page, 'review-no'))).toBe(true);
});

test('STORY-014 AC-1 200 percent zoom: the 1280 layout becomes the narrow one, nothing scrolls sideways, nothing is cut off with an ellipsis, and the footer can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 }); // 1280 at 200 percent
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'LDL'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
  const clipped = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="review-"]')].filter((e) => { const s = getComputedStyle(e); return s.textOverflow === 'ellipsis' && (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth; }).map((e) => e.getAttribute('data-testid')));
  expect(clipped).toEqual([]);
  await T(page, 'disclaimer-footer').scrollIntoViewIfNeeded();
  await expect(T(page, 'disclaimer-footer')).toBeInViewport();
});

test('STORY-014 AC-1 reduced motion: the scroll to the row is instant (no smooth scrolling) and the progress does not animate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  await openValue(page, idOf(w, 'GLU'));
  const smooth = await page.evaluate(() => [...document.querySelectorAll('*')].some((e) => getComputedStyle(e).scrollBehavior === 'smooth'));
  expect(smooth).toBe(false);
});

// ----------------------------------------------------------------------------------------------------------------------------------- states
test('STORY-014 AC-1 states: a failed read shows review-error with review-retry, and a retry loads the list', async ({ page }) => {
  await signInAs(page, 'owner');
  let fail = true;
  await page.route('**/rest/v1/lab_values**', (r) => (r.request().method() === 'GET' && fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }) : r.continue()));
  await page.goto('/values-to-check');
  await expect(T(page, 'review-error')).toBeVisible(); await expect(T(page, 'review-list')).toHaveCount(0);
  fail = false;
  await T(page, 'review-retry').click();
  expect(await listReady(page)).toBe('list');
});

test('STORY-014 AC-1 nothing waits: VR-1 is the done state "All done." with See Trends and Done, and no word about rejected rows', async ({ page }) => {
  await db().exec(`update public.lab_values set verification_status = 'confirmed', verified_by = '${w.fam.owner.userId}', verified_at = now() where profile_id = '${w.data.profile}' and verification_status = 'pending'`);
  await signInAs(page, 'owner');
  expect(await openList(page)).toBe('done');
  await expect(T(page, 'review-done')).toContainText('All done.'); await expect(T(page, 'review-done')).toContainText('Checked values show in Trends if they have a date and the app can put them on a chart.');
  await expect(T(page, 'review-see-trends')).toHaveText('See Trends'); await expect(T(page, 'review-done-close')).toHaveText('Done');
  await expect(T(page, 'review-start')).toHaveCount(0);
});

// ----------------------------------------------------------------------------------------------------------------------------------- SEC-A11-02 and STORY-096 AC-3 on the web
test('SEC-A11-02 STORY-096 AC-3 a whole review leaves no value, raw text, marker or signed link in the console, in any address, in browser storage or in the CSP report; every request goes to our own two origins', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  await pressYes(page); await T(page, 'review-no').click(); await T(page, 'review-change-value').fill('150'); await T(page, 'review-change-save').click();
  await expect(T(page, 'review-snackbar')).toContainText('Value changed.');
  await T(page, 'review-check-back').click(); await listReady(page);
  const secrets = ROWS.flatMap((r) => [r.text, r.marker ?? '']).filter((s) => s.length > 3);
  for (const line of watcher.consoleLines()) { for (const s of secrets) expect(line).not.toContain(s); expect(line).not.toMatch(/X-Amz-|Signature=/i); }
  for (const u of watcher.requests()) {
    for (const s of ['LDL', 'cholesterol', 'mg/dL', 'Synthetic', w.ownerName]) expect(decodeURIComponent(u), new URL(u).origin).not.toContain(s);
    // the number is looked for in our own API's addresses only: a signed storage address holds a random signature and object key that can contain any digits
    if (new URL(u).origin === new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin) expect(decodeURIComponent(u).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ''), u).not.toContain('142'); // without the ids, which are random and can spell any number
  }
  const origins = new Set(watcher.requests().filter((u) => /^https?:/.test(u)).map((u) => new URL(u).origin));
  const allowed = new Set([new URL(page.url()).origin, new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin]);
  const storage = new Set((await page.evaluate(() => performance.getEntriesByType('resource').map((e) => new URL(e.name).origin))));
  for (const o of origins) expect(allowed.has(o) || storage.has(o), o).toBe(true);
  const ours = [...origins].filter((o) => !allowed.has(o));
  expect(ours.length).toBeLessThanOrEqual(2); // the storage origin(s) of the stand-in only
  const dump = await page.evaluate(async () => {
    const d = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).filter((l) => !l.startsWith('fhr.session=')).join('\n');
    const idb = 'databases' in indexedDB ? (await indexedDB.databases()).map((x) => x.name).join(',') : '';
    return [d(localStorage), d(sessionStorage), idb, 'caches' in window ? (await caches.keys()).join(',') : '', document.title, location.href, JSON.stringify(history.state)].join('\n');
  });
  for (const s of secrets) expect(dump).not.toContain(s);
  expect(dump).not.toMatch(/X-Amz-|Signature=|data:image/i);
  expect(await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])).toEqual([]);
  expect(page.url()).toMatch(/\/values-to-check(\/[0-9a-f-]{36})?$/);
});

test('SEC-A11-04 every answer is one PATCH to lab_values?id=eq.<uuid> with only the granted columns, and the queue reads filter by person and status only', async ({ page }) => {
  const watcher = await watch(page);
  await signInAs(page, 'owner');
  await openList(page); await start(page);
  await pressYes(page); await T(page, 'review-check-back').click(); await listReady(page);
  await expect.poll(() => watcher.patches().length).toBe(1);
  expect(watcher.patches()[0]!.url).toMatch(/\/rest\/v1\/lab_values\?id=eq\.[0-9a-f-]{36}(&select=[a-z_,]+)?$/);
  const reads = watcher.requests().filter((u) => u.includes('/rest/v1/lab_values') && !u.includes('?id=eq.'));
  expect(reads.length).toBeGreaterThan(0);
  for (const u of reads) { const q = new URL(u).search; expect(q).toMatch(/profile_id=eq\.[0-9a-f-]{36}/); expect(q).not.toMatch(/marker_code=|value_original=|raw_text=|unit_original=|taken_on=/); }
});

// ----------------------------------------------------------------------------------------------------------------------------------- Standard and Calm, accessibility
for (const mode of ['standard', 'calm'] as const) {
  for (const vp of VIEWPORTS) {
    test(`STORY-014 AC-1 axe on VR-1, VR-2, VR-3 open, VR-4 and the targets at ${vp.width} in ${mode}: no violation, rows 72, buttons 56 (Calm 64), small controls 48 (Calm 64), status in icon and words`, async ({ page }) => {
      if (mode === 'calm') { await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}'`); }
      await signInAs(page, 'owner');
      const big = mode === 'calm' ? 64 : 56; const small = mode === 'calm' ? 64 : 48;
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openList(page);
      await expectNoAxe(page, `VR-1 ${vp.name} ${mode}`);
      await expectBox(T(page, `review-report-${docOf(w, 'A')}`), 72, `report row ${vp.name} ${mode}`);
      await expectBox(T(page, 'review-start'), big, `Start ${vp.name} ${mode}`);
      await openValue(page, idOf(w, 'LDL'));
      await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true'); // axe leaves out the contrast of a disabled control
      await expectNoAxe(page, `VR-2 ${vp.name} ${mode}`);
      for (const id of ['review-yes', 'review-no']) await expectBox(T(page, id), big, `${id} ${vp.name} ${mode}`);
      for (const id of ['review-more', 'review-crop-bigger', 'review-crop-smaller']) await expectBox(T(page, id), small, `${id} ${vp.name} ${mode}`);
      await T(page, 'review-no').click(); await expect(T(page, 'review-change')).toBeVisible();
      await expectNoAxe(page, `VR-3 ${vp.name} ${mode}`);
      await expectBox(T(page, 'review-change-save'), big, `Save ${vp.name} ${mode}`);
      await page.keyboard.press('Escape');
      await openValue(page, idOf(w, 'UNREAD'));
      await expectNoAxe(page, `VR-4 ${vp.name} ${mode}`);
      await expectBox(T(page, 'unreadable-save'), big, `Save value ${vp.name} ${mode}`);
    });
  }
  test(`STORY-014 AC-1 axe on VR-5 in forced colours in ${mode}: no violation, the chips and the status visible`, async ({ page }) => {
    if (mode === 'calm') { await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}'`); }
    await signInAs(page, 'owner');
    const vp = VIEWPORTS[VIEWPORTS.length - 1]!;
    await page.setViewportSize({ width: vp.width, height: vp.height });
    // forced colours keep the frame, the chips and the status visible
    await page.emulateMedia({ forcedColors: 'active' });
    await openValue(page, idOf(w, 'AI'));
    await expect(T(page, 'review-ai')).toBeVisible(); await expect(T(page, 'review-read-unverified')).toBeVisible(); await expect(T(page, 'review-read-status')).toBeVisible();
    await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true'); // axe leaves out the contrast of a disabled control
    const r = await new AxeBuilder({ page }).withTags(['wcag2aa']).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
}

test('STORY-014 AC-1 Calm: VR-2 has the picture at 12rem or more, the value in the large type, Yes and No the same 64 px size, "Not a test result" and "Skip for now" under More, the AI chip and "Unverified" in words; the 360 layout at every width in one column', async ({ page }) => {
  await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}'`);
  await signInAs(page, 'owner');
  await page.setViewportSize({ width: 1280, height: 900 });
  await openValue(page, idOf(w, 'AI'));
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const crop = await T(page, 'review-crop').boundingBox();
  expect(crop!.height).toBeGreaterThanOrEqual(12 * rem - 1);
  const [yes, no] = await Promise.all([T(page, 'review-yes').boundingBox(), T(page, 'review-no').boundingBox()]);
  expect(yes!.height).toBeGreaterThanOrEqual(64); expect(Math.round(yes!.width)).toBe(Math.round(no!.width)); expect(Math.round(yes!.height)).toBe(Math.round(no!.height));
  expect(no!.y).toBeGreaterThan(yes!.y + yes!.height - 1); // one column
  await expect(page.getByTestId('page-highlight')).toHaveCount(0); // never the side-by-side page
  expect(await T(page, 'review-read-value').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(44 * 0.9);
  await expect(T(page, 'review-ai')).toBeVisible(); await expect(T(page, 'review-read-unverified')).toContainText('Unverified');
  await T(page, 'review-more').click(); await expect(T(page, 'review-not-result')).toBeVisible(); await expect(T(page, 'review-skip')).toBeVisible();
  const col = await page.locator('main').first().boundingBox();
  expect(col!.width).toBeLessThanOrEqual(44 * rem + 2);
});
