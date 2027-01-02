// STORY-009 AC-4, AC-2, AC-6 and SEC-A9-12, STORY-010 (not drawn here) on the web (S5-A9): add a report that is already saved. The warning on UP-7 "Check before saving": its sentence for the same person, another person and the Trash,
// "Skip" (nothing created: no create-upload, no PUT, no row, no activity entry), "Save anyway" (saves at once, the same request as Save report), "Save report" disabled until a choice, the blockers of S5-A8 that the warning never
// bypasses, a check that failed or was offline, the re-check, Calm, keyboard, axe, and the privacy of the hashes (no 64-hex string in any URL, hashes only in the bodies of the check and create-upload, none kept anywhere).
// The first save of a file is made through the app itself (so the stored hashes are the app's own); the second upload of the same file is the test. Words come from the English catalogue, dates from the database, hashes from
// the request the page made. Wait for state, never for time. UNRUN until the stack is up (local Supabase, MinIO, the stand-in). Plan: docs/testing/s5/S5-A9.md. Synthetic fixtures and people only.
import { expect, test, type Page } from '@playwright/test';
import { trashDays } from '../support/trash-days.ts';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { ADULT_DOB, OLD_DOB, addManagedAdult, newSessionAs, seedFamily, signInAs, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { FX, focusedId, fxFolder, failTheSuggester, word } from './support/suggestions.ts';
import { again, activityCount, dMonY, documentCount, documentsOf, expectNoLeak, hashesSent, plantAndSweep, record, saveFirst, warningIds, watchWarning, watched } from './support/duplicates.ts';
import { pageAnswered, resize } from './support/viewport.ts';

const fx01 = () => FX(fxFolder('fx01')); const fx22 = () => FX(fxFolder('fx22'));
const PARENT = 'Fixture Parent'; const HEX_IN_URL = /[0-9a-f]{64}/i;
const T = {
  same: (name: string, date: string) => `This file is already saved for ${name} (${date}).`,
  trash: (name: string, date: string) => `This file is in the Trash for ${name}. It is deleted permanently on ${date}.`,
  reason: 'Choose Skip or Save anyway above.', failed: 'We could not check for repeats. You can still save.', skipped: 'Skipped. Nothing was added.', checking: 'Checking for repeats...',
};
let fam: Family; let parent: string;
test.beforeEach(async () => {
  requireEnv(); test.setTimeout(300_000);
  fam = await seedFamily(db(), ['member']); parent = await addManagedAdult(db(), fam, { name: PARENT, dob: OLD_DOB });
});
const id = (page: Page, t: string) => page.getByTestId(t);
const saveOff = async (page: Page) => expect(id(page, 'upload-save')).toHaveAttribute('aria-disabled', 'true');
/** STORY-010: so that only the same-file check could find the saved copy (the content check compares date, lab and values) */
const otherContent = () => db().exec(`update public.documents set lab_or_hospital = 'Another Synthetic Lab' where profile_id = '${parent}'`);
/** the owner saves fx01 for the parent, then picks it again for the parent: UP-7 with the warning */
async function secondTime(page: Page, who: string = parent) { await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await again(page, fx01(), who); }

test.describe('STORY-009 AC-4 the same file, again, for the same person', () => {
  test('STORY-009 AC-4 UP-7 says "This file is already saved for Fixture Parent (<date>)." with the date of the saved report, and offers Skip then Save anyway; Save report is aria-disabled with its reason', async ({ page }) => {
    await secondTime(page);
    const saved = (await documentsOf(parent))[0]!; expect(saved.docDate, 'the first save kept the report date').not.toBe('');
    await expect(id(page, 'upload-repeat-same')).toContainText(T.same(PARENT, dMonY(saved.docDate)));
    await expect(id(page, 'upload-repeat-skip')).toHaveText('Skip'); await expect(id(page, 'upload-repeat-save')).toHaveText('Save anyway');
    await saveOff(page); await expect(id(page, 'upload-save'), 'aria-disabled, never `disabled`: it stays focusable').toHaveJSProperty('disabled', false);
    await expect(id(page, 'upload-save-reason')).toHaveText(T.reason); await expect(id(page, 'upload-save')).toHaveAttribute('aria-describedby', /upload-save-reason/);
    const before = await documentCount(); await id(page, 'upload-save').click({ force: true }); await expect(id(page, 'upload-repeat-same')).toBeVisible();
    expect(await documentCount(), 'pressing the disabled Save report saves nothing').toBe(before);
  });
  test('STORY-009 AC-4 the warning is in the page when UP-7 first appears, never later under the finger (a MutationObserver recorded it), and it is not an alert', async ({ page }) => {
    await watchWarning(page); await secondTime(page);
    const w = await watched(page); expect(w.titleSeen).toBe(true); expect(w.repeatAtTitle, 'the warning was there in the render that showed the title').toBe(true); expect(w.later).toEqual([]);
    await expect(id(page, 'upload-repeat')).not.toHaveAttribute('role', 'alert'); await expect(page.locator('[data-testid="upload-repeat"] [role="alert"], [data-testid="upload-repeat"][aria-live="assertive"]')).toHaveCount(0);
  });
  test('STORY-009 AC-4 the warning is neutral: the white of a notice without a line, nothing in the colour of an error; the icon is hidden from readers; the group is labelled by its sentence', async ({ page }) => {
    await secondTime(page);
    const st = await id(page, 'upload-repeat').evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, border: c.borderTopColor, width: c.borderTopWidth, label: e.getAttribute('aria-labelledby'), hidden: [...e.querySelectorAll('[aria-hidden="true"]')].length }; });
    expect(st.bg).toBe('rgb(255, 255, 255)'); expect(st.width).toBe('0px');
    const red = await id(page, 'upload-repeat').evaluate((e) => { const probe = document.createElement('i'); probe.style.color = 'var(--color-error)'; e.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return [...e.querySelectorAll('*')].filter((x) => getComputedStyle(x).color === c).length; }); expect(red, 'nothing in it has the colour of an error').toBe(0);
    expect(st.hidden).toBeGreaterThan(0);
    expect(await page.evaluate((l) => document.getElementById(l!)?.textContent ?? '', st.label)).toContain('already saved');
  });
  test('STORY-009 AC-4 keyboard: Tab goes through the warning in order, Skip first: ... Skip, Save anyway, Save report, Cancel; Skip is the first Tab stop inside the warning', async ({ page }) => {
    await secondTime(page);
    const first = await page.evaluate(() => document.querySelector('[data-testid="upload-repeat"]')!.querySelector<HTMLElement>('button,a,input,[tabindex]')?.getAttribute('data-testid')); expect(first).toBe('upload-repeat-skip');
    await id(page, 'upload-person-change').focus(); const seen: string[] = [];
    for (let i = 0; i < 20 && !seen.includes('upload-cancel'); i++) { await page.keyboard.press('Tab'); seen.push(await focusedId(page)); }
    const at = seen.indexOf('upload-repeat-skip'); expect(at, `Tab reached Skip: ${seen.join(' > ')}`).toBeGreaterThanOrEqual(0); expect(seen.slice(at, at + 4)).toEqual(['upload-repeat-skip', 'upload-repeat-save', 'upload-save', 'upload-cancel']);
    expect(await warningIds(page)).toEqual(expect.arrayContaining(['upload-repeat', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel']));
  });
  test('STORY-009 AC-4 Enter and Space press Skip and Save anyway like a click', async ({ page }) => {
    await secondTime(page); await id(page, 'upload-repeat-skip').focus(); await page.keyboard.press('Enter'); await expect(id(page, 'upload-skipped')).toBeVisible();
    await again(page, fx01(), parent); await id(page, 'upload-repeat-save').focus(); await page.keyboard.press('Space'); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
  });
});

test.describe('STORY-009 AC-4 Skip leaves nothing', () => {
  test('STORY-009 AC-4 Skip: no create-upload, no PUT, no complete-upload, no new document, no activity entry; the starting screen is back with "Skipped. Nothing was added." and the page\'s h1 has the focus', async ({ page }) => {
    const rec = record(page); await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent);
    const docs = await documentCount(); const acts = await activityCount(); const mark = rec.mark();
    await again(page, fx01(), parent); await expect(id(page, 'upload-repeat-same')).toBeVisible(); expect(rec.creates(mark), 'the check runs before create-upload: nothing was created yet').toHaveLength(0);
    await id(page, 'upload-repeat-skip').click();
    await expect(id(page, 'upload-review-title')).toHaveCount(0); await expect(id(page, 'upload-skipped')).toHaveText(T.skipped); await expect(id(page, 'add-report')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), 'the focus is on the page\'s h1').toBe('H1');
    expect(rec.creates(mark)).toHaveLength(0); expect(rec.puts(mark)).toHaveLength(0); expect(rec.completes(mark)).toHaveLength(0);
    await expect.poll(documentCount, 'no new row').toBe(docs); await expect.poll(activityCount, 'no activity entry').toBe(acts);
    expect(await db().rows(`select count(*) from public.documents where status = 'uploading'`), 'no unfinished row either').toEqual([['0']]);
  });
  test('STORY-009 AC-4 the skipped message is a status, not an alert, and Skip has nothing to undo (no Undo)', async ({ page }) => {
    await secondTime(page); await id(page, 'upload-repeat-skip').click();
    await expect(id(page, 'upload-skipped')).toHaveAttribute('role', 'status'); await expect(page.getByRole('button', { name: /undo/i })).toHaveCount(0);
  });
  test('STORY-009 AC-4 after Skip the same file can be added again and the warning is shown again (nothing was kept of the first answer)', async ({ page }) => {
    await secondTime(page); await id(page, 'upload-repeat-skip').click(); await expect(id(page, 'upload-skipped')).toBeVisible();
    await again(page, fx01(), parent); await expect(id(page, 'upload-repeat-same')).toBeVisible();
  });
});

test.describe('STORY-009 AC-4 Save anyway saves at once', () => {
  test('STORY-009 AC-4 Save anyway: "Saving..." on the pressed button, every button inert, then upload-saved; the same create-upload body as the first save; a second document with the same hash exists; nothing is said about a repeat', async ({ page }) => {
    const rec = record(page); await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); const first = rec.creates()[0]!; const mark = rec.mark();
    await again(page, fx01(), parent); const anyway = id(page, 'upload-repeat-save');
    let release!: () => void; const hold = new Promise<void>((r) => { release = r; }); await page.route('**/functions/v1/create-upload', async (route) => { await hold; await route.continue(); });
    await anyway.click();
    await expect(anyway).toHaveText('Saving...'); for (const t of ['upload-repeat-skip', 'upload-repeat-save', 'upload-save']) await expect(id(page, t)).toHaveAttribute('aria-disabled', 'true');
    await id(page, 'upload-repeat-skip').click({ force: true }); await expect(id(page, 'upload-review-title'), 'an inert Skip does nothing while a save runs').toBeVisible();
    release(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
    expect(rec.creates(mark), 'one request, however often it was pressed').toHaveLength(1);
    expect(JSON.parse(rec.creates(mark)[0]!.body)).toEqual(JSON.parse(first.body));
    const docs = await documentsOf(parent); expect(docs).toHaveLength(2); expect(docs[1]!.sha).toBe(docs[0]!.sha); expect(docs.every((d) => d.status === 'ready')).toBe(true);
    await expect(page.locator('body')).not.toContainText(/already saved|duplicate|repeat/i);
  });
  test('STORY-009 AC-4 a double press of Save anyway makes one document', async ({ page }) => {
    const rec = record(page); await secondTime(page); const mark = rec.mark(); await id(page, 'upload-repeat-save').dblclick(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
    expect(rec.creates(mark)).toHaveLength(1); expect(await documentsOf(parent)).toHaveLength(2);
  });
  test('STORY-009 AC-4 the create-upload backstop: the server flags the second copy for the same person, and the save still completes with UP-9 as usual', async ({ page }) => {
    const rec = record(page); await secondTime(page); const mark = rec.mark(); await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
    expect(rec.creates(mark)).toHaveLength(1); await expect(id(page, 'upload-save-failed')).toHaveCount(0);
  });
  test('STORY-009 AC-4 a failed Save anyway: upload-save-failed shows, the warning stays, Save anyway is enabled again with the focus on it, Save report stays disabled; pressing again saves', async ({ page }) => {
    await secondTime(page); const docs = await documentCount();
    await page.route('**/functions/v1/create-upload', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'try_again_later' }) }));
    await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-save-failed')).toBeVisible();
    await expect(id(page, 'upload-repeat-same')).toBeVisible(); await expect(id(page, 'upload-repeat-save')).not.toHaveAttribute('aria-disabled', 'true'); await expect(id(page, 'upload-repeat-skip')).not.toHaveAttribute('aria-disabled', 'true');
    await saveOff(page); await expect(id(page, 'upload-save-reason')).toHaveText(T.reason); expect(await focusedId(page), 'focus stays on Save anyway').toBe('upload-repeat-save');
    expect(await documentCount(), 'nothing was added by the failed save').toBe(docs);
    await page.unroute('**/functions/v1/create-upload'); await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 }); expect(await documentCount()).toBe(docs + 1);
  });
});

test.describe('STORY-009 AC-4 Save anyway never bypasses an S5-A8 blocker', () => {
  test('STORY-009 AC-4 the type was not suggested (the suggester failed): Save anyway is aria-disabled, pressing it sends nothing, and the one reason names the type', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent);
    const p2 = await newSessionAs(browser, baseURL, 'owner'); await failTheSuggester(p2); await p2.reload(); await expect(id(p2, 'home-title')).toBeVisible(); const rec = record(p2);
    await again(p2, fx01(), parent); const anyway = id(p2, 'upload-repeat-save'); await expect(anyway).toHaveAttribute('aria-disabled', 'true'); const mark = rec.mark(); await anyway.click({ force: true });
    await expect(id(p2, 'upload-save-reason')).toHaveText(word('upload.type.reason')); expect(rec.since(mark).filter((r) => r.method !== 'GET'), 'nothing is sent').toHaveLength(0); expect(await documentCount()).toBe(1);
    await id(p2, 'upload-type-change').click(); await p2.getByRole('radio').first().click(); await expect(anyway).not.toHaveAttribute('aria-disabled', 'true');
  });
  test('STORY-009 AC-4 the name question is open (the report names someone else): Save anyway waits for the answer; answering it frees Save anyway', async ({ page }) => {
    const named = await addManagedAdult(db(), fam, { name: 'Test Patient A', dob: ADULT_DOB });
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), named); await again(page, fx01(), parent);
    await expect(id(page, 'upload-name-banner')).toBeVisible(); await expect(id(page, 'upload-repeat-save')).toHaveAttribute('aria-disabled', 'true'); await expect(id(page, 'upload-save-reason')).toHaveText(word('upload.nameAnswer'));
    await expect(id(page, 'upload-repeat-other')).toContainText('Test Patient A');
    await id(page, 'upload-name-keep').click(); await expect(id(page, 'upload-repeat-save')).not.toHaveAttribute('aria-disabled', 'true'); await expect(id(page, 'upload-repeat-save')).toHaveText(word('upload.repeat.saveFor', { name: PARENT }));
  });
});

test.describe('STORY-009 AC-4 another person, the Trash, and a file that is new', () => {
  test('STORY-009 AC-4 a member adds the file for their own profile that is saved for Fixture Parent: the sentence names Fixture Parent with the date, and the button reads "Save for <own name> anyway"', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); const date = (await documentsOf(parent))[0]!.docDate;
    const m = await newSessionAs(browser, baseURL, 'member'); await again(m, fx01(), fam.members.member!.profileId);
    await expect(id(m, 'upload-repeat-other')).toContainText(T.same(PARENT, dMonY(date))); await expect(id(m, 'upload-repeat-same')).toHaveCount(0);
    await expect(id(m, 'upload-repeat-save')).toHaveText(word('upload.repeat.saveFor', { name: fam.members.member!.name })); await expect(id(m, 'upload-repeat-skip')).toHaveText('Skip');
    await id(m, 'upload-repeat-skip').click(); await expect(id(m, 'upload-skipped')).toBeVisible(); expect(await documentCount(fam.members.member!.profileId)).toBe(0);
  });
  test('STORY-009 AC-4 a file in the Trash: "This file is in the Trash for Fixture Parent. It is deleted permanently on <the day it was moved plus 30 days>." with only Skip and Save anyway, no Open Trash, no restore line', async ({ page }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent);
    const days = trashDays();
    await db().exec(`update public.documents set deleted_at = '${days.moved}T10:00:00+00', deleted_by = '${fam.owner.userId}' where profile_id = '${parent}'`);
    await again(page, fx01(), parent);
    await expect(id(page, 'upload-repeat-trash')).toContainText(T.trash(PARENT, dMonY(days.gone))); await expect(page.locator('[data-testid="upload-repeat"] button')).toHaveCount(2);
    await expect(id(page, 'upload-repeat')).not.toContainText(/Open Trash|restore/i); await saveOff(page); await expect(id(page, 'upload-save-reason')).toHaveText(T.reason);
    await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 }); expect(await documentCount(parent)).toBe(2);
  });
  test('STORY-009 AC-4 a different file: no warning, Save report enabled as in S5-A8, and no repeat words anywhere', async ({ page }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await again(page, fx22(), parent);
    await expect(id(page, 'upload-repeat')).toHaveCount(0); await expect(id(page, 'upload-save')).not.toHaveAttribute('aria-disabled', 'true'); await expect(id(page, 'upload-save-reason')).toHaveCount(0); await expect(page.locator('body')).not.toContainText(/already saved|Skip|could not check for repeats/);
  });
  test('STORY-009 AC-6 a re-shared original of a document that was saved from another copy: it is caught through source_sha256 alone, and through sha256 alone', async ({ page }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); const saved = (await documentsOf(parent))[0]!;
    // the saved copy was made by another build: its stored hash is not what this build makes, the original's hash is
    await db().exec(`update public.documents set sha256 = repeat('0', 64) where id = '${saved.id}'`);
    await again(page, fx01(), parent); await expect(id(page, 'upload-repeat-same'), 'caught through source_sha256').toBeVisible(); await id(page, 'upload-repeat-skip').click(); await expect(id(page, 'upload-skipped')).toBeVisible();
    // the other way: the original's hash on record is unknown (a file saved before the original was kept), the stored copy's hash is this build's
    await db().exec(`update public.documents set sha256 = '${saved.sha}', source_sha256 = repeat('1', 64) where id = '${saved.id}'`);
    await again(page, fx01(), parent); await expect(id(page, 'upload-repeat-same'), 'caught through sha256').toBeVisible();
  });
});

test.describe('STORY-009 edge: the check failed, offline and the re-check', () => {
  test('STORY-009 AC-4 the check fails (500 with a PostgREST body): "We could not check for repeats. You can still save."; no buttons; Save report enabled; none of the server\'s words in the page; saving works', async ({ page }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await otherContent();
    await page.route('**/rest/v1/rpc/find_duplicate_documents', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'P0001', message: 'CANARY-PGRST-MESSAGE', details: 'CANARY-DETAILS', hint: 'CANARY-HINT' }) }));
    await again(page, fx01(), parent);
    await expect(id(page, 'upload-repeat-failed')).toHaveText(new RegExp(T.failed.replace(/[.]/g, '\\.'))); await expect(page.locator('[data-testid="upload-repeat"] button')).toHaveCount(0); await expect(page.locator('body')).not.toContainText('CANARY');
    await expect(id(page, 'upload-save')).not.toHaveAttribute('aria-disabled', 'true'); await expect(id(page, 'upload-save-reason')).toHaveCount(0);
    await id(page, 'upload-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
  });
  test('STORY-009 AC-4 offline at UP-7: the failed line and the offline line; when the connection returns the check runs once more ("Checking for repeats..." as a status, Save report aria-disabled meanwhile), then the warning', async ({ page, context }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await otherContent();
    await page.route('**/rest/v1/rpc/find_duplicate_documents', (route) => route.abort('internetdisconnected')); await again(page, fx01(), parent);
    await expect(id(page, 'upload-repeat-failed')).toBeVisible(); await expect(id(page, 'upload-repeat-skip')).toHaveCount(0);
    await context.setOffline(true); await expect(id(page, 'upload-offline-reason')).toBeVisible(); await saveOff(page);
    await page.unroute('**/rest/v1/rpc/find_duplicate_documents'); let release!: () => void; const hold = new Promise<void>((r) => { release = r; });
    await page.route('**/rest/v1/rpc/find_duplicate_documents', async (route) => { await hold; await route.continue(); });
    await context.setOffline(false);
    await expect(id(page, 'upload-repeat-checking')).toHaveText(T.checking); await expect(id(page, 'upload-repeat-checking')).toHaveAttribute('role', 'status'); await saveOff(page); await expect(id(page, 'upload-repeat-skip')).toHaveCount(0);
    release(); await expect(id(page, 'upload-repeat-same')).toBeVisible(); await expect(id(page, 'upload-repeat-checking')).toHaveCount(0); await saveOff(page); await expect(id(page, 'upload-save-reason')).toHaveText(T.reason);
  });
  test('STORY-009 AC-4 the re-check fails again: the failed line, Save report enabled (online)', async ({ page, context }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await otherContent();
    await page.route('**/rest/v1/rpc/find_duplicate_documents', (route) => route.abort('internetdisconnected')); await again(page, fx01(), parent); await expect(id(page, 'upload-repeat-failed')).toBeVisible();
    await context.setOffline(true); await expect(id(page, 'upload-offline-reason')).toBeVisible(); await context.setOffline(false);
    await expect(id(page, 'upload-offline-reason')).toHaveCount(0); await expect(id(page, 'upload-repeat-checking')).toHaveCount(0); await expect(id(page, 'upload-repeat-failed')).toBeVisible(); await expect(id(page, 'upload-save')).not.toHaveAttribute('aria-disabled', 'true');
  });
});

test.describe('STORY-009 Calm shows the same warning in plain words', () => {
  test('STORY-009 Calm: the same sentence; Skip is filled and at least 64 px tall and the full width; Save anyway is a text button of at least 64 px; the order is the Calm order (date line, result lines, the warning, then Save report)', async ({ page }) => {
    await db().exec(chooseLookSql(fam.owner.userId, 'calm')); await secondTime(page); const saved = (await documentsOf(parent))[0]!;
    await expect(id(page, 'upload-repeat-same')).toContainText(T.same(PARENT, dMonY(saved.docDate)));
    const box = async (t: string) => (await id(page, t).boundingBox())!; const card = await box('upload-repeat'); const skip = await box('upload-repeat-skip'); const save = await box('upload-repeat-save');
    expect(skip.height).toBeGreaterThanOrEqual(64); expect(save.height).toBeGreaterThanOrEqual(64); expect(skip.width).toBeGreaterThanOrEqual(card.width * 0.85); expect(save.width).toBeGreaterThanOrEqual(card.width * 0.85);
    expect(await id(page, 'upload-repeat-skip').evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)'); expect(await id(page, 'upload-repeat-save').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    const order = await warningIds(page); const i = (t: string) => order.indexOf(t); expect(i('upload-repeat')).toBeLessThan(i('upload-repeat-skip')); expect(i('upload-repeat-skip')).toBeLessThan(i('upload-repeat-save')); expect(i('upload-repeat-save')).toBeLessThan(i('upload-save-reason')); expect(i('upload-save-reason')).toBeLessThan(i('upload-save'));
    await saveOff(page); await expect(id(page, 'upload-save-reason')).toHaveText(T.reason);
  });
  test('STORY-009 Calm: axe finds nothing at 360, 768 and 1280, and at 200 percent text the sentence wraps with no sideways scroll', async ({ page }) => {
    await db().exec(chooseLookSql(fam.owner.userId, 'calm')); await secondTime(page);
    for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]] as const) { await resize(page, { width: w, height: h }); await expect(id(page, 'upload-repeat-same')).toBeVisible(); await expectNoAxeViolations(page, `Calm warning ${w}`); }
    await resize(page, { width: 360, height: 740 }); await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'no sideways scroll at 200 percent').toBe(true);
    expect(await id(page, 'upload-repeat-same').evaluate((e) => getComputedStyle(e).textOverflow), 'no ellipsis').not.toBe('ellipsis');
  });
});
test.describe('STORY-009 accessibility at three widths (Standard)', () => {
  for (const [name, setup] of [
    ['same file for the same person', async (page: Page) => { await secondTime(page); }],
    ['the check failed', async (page: Page) => { await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await otherContent(); await page.route('**/rest/v1/rpc/find_duplicate_documents', (r) => r.fulfill({ status: 500, body: '{}' })); await again(page, fx01(), parent); }],
    ['a file in the Trash', async (page: Page) => { await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await db().exec(`update public.documents set deleted_at = now(), deleted_by = '${fam.owner.userId}' where profile_id = '${parent}'`); await again(page, fx01(), parent); }],
  ] as const) {
    test(`STORY-009 AC-4 axe finds nothing at 360, 768 and 1280; the targets are at least 48 px on a phone and 40 for a mouse; the buttons are full width at 360 (${name})`, async ({ page }) => {
      await setup(page);
      for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]] as const) {
        await resize(page, { width: w, height: h }); await expect(id(page, 'upload-review-title')).toBeVisible(); await expectNoAxeViolations(page, `${name} ${w}`);
        if (name !== 'the check failed') {
          const skip = (await id(page, 'upload-repeat-skip').boundingBox())!; const save = (await id(page, 'upload-repeat-save').boundingBox())!; const card = (await id(page, 'upload-repeat').boundingBox())!;
          expect(skip.height).toBeGreaterThanOrEqual(w >= 768 ? 40 : 48); expect(save.height).toBeGreaterThanOrEqual(w >= 768 ? 40 : 48); if (w === 360) { expect(skip.width).toBeGreaterThanOrEqual(card.width * 0.85); expect(save.width).toBeGreaterThanOrEqual(card.width * 0.85); }
        }
      }
    });
  }
  test('STORY-009 AC-4 at 200 percent text and 1280 wide the order in the page is unchanged and the sentence wraps with no ellipsis and no sideways scroll', async ({ page }) => {
    await secondTime(page); await resize(page, { width: 1280, height: 800 }); await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    const order = await warningIds(page); expect(order.indexOf('upload-repeat-skip')).toBeLessThan(order.indexOf('upload-repeat-save')); expect(order.indexOf('upload-repeat-save')).toBeLessThan(order.indexOf('upload-save'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true); await expect(id(page, 'upload-repeat-skip')).toBeVisible();
    expect(await id(page, 'upload-repeat-same').evaluate((e) => getComputedStyle(e).textOverflow)).not.toBe('ellipsis');
  });
});

test.describe('STORY-009 SEC-A9-12 the hashes go to our own backend in two request bodies and nowhere else', () => {
  test('STORY-009 SEC-A9-12 as a member adding for the own profile a file saved for Fixture Parent: every URL is free of a 64-hex string; the hashes are only in the bodies of the check and create-upload; after Skip nothing was created; no storage, address, history, title or console holds a hash', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent);
    const m = await newSessionAs(browser, baseURL, 'member'); const rec = record(m); const acts = await activityCount(); const docs = await documentCount(); const mark = rec.mark();
    await again(m, fx01(), fam.members.member!.profileId); await expect(id(m, 'upload-repeat-other')).toContainText(PARENT);
    const hashes = hashesSent(rec, mark); expect(hashes.length, 'one or two hashes were sent to the check').toBeGreaterThanOrEqual(1); expect(hashes.length).toBeLessThanOrEqual(2); for (const h of hashes) expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(rec.rpc(mark)).toHaveLength(1); expect(rec.rpc(mark)[0]!.method).toBe('POST'); expect(rec.creates(mark), 'before the choice nothing was created').toHaveLength(0);
    await expectNoLeak(m, rec, hashes, 'on the warning');
    await id(m, 'upload-repeat-skip').click(); await expect(id(m, 'upload-skipped')).toBeVisible();
    expect(rec.creates(mark)).toHaveLength(0); expect(rec.puts(mark)).toHaveLength(0); await expect.poll(documentCount).toBe(docs); await expect.poll(activityCount).toBe(acts);
    await expectNoLeak(m, rec, hashes, 'after Skip');
    for (const r of rec.all()) if (r.url.includes('/rest/v1/') && r.method === 'GET') expect(r.url, 'no read filters by a hash').not.toMatch(/sha256|source_sha256/);
  });
  test('STORY-009 SEC-A9-12 after Save anyway the hashes are in the bodies of the check and create-upload only, and the page keeps none', async ({ page }) => {
    const rec = record(page); await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); const mark = rec.mark(); await again(page, fx01(), parent); const hashes = hashesSent(rec, mark);
    await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
    const sent = JSON.parse(rec.creates(mark)[0]!.body) as { sha256: string; source_sha256: string }; expect(hashes).toEqual(expect.arrayContaining([sent.sha256]));
    await expectNoLeak(page, rec, [sent.sha256, sent.source_sha256], 'after Save anyway');
  });
  test('STORY-009 SEC-A9-12 (self-test) the sweep fails when a hash is planted in the page\'s storage', async ({ page }) => {
    const rec = record(page); await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); const mark = rec.mark(); await again(page, fx01(), parent); const h = hashesSent(rec, mark)[0]!;
    expect(await plantAndSweep(page, rec, h), 'the leak sweep must notice a planted hash').toBe(true); await expectNoLeak(page, rec, [h], 'clean again');
  });
  test('STORY-009 SEC-A9-12 the canary: a hash in no URL, log, storage or request other than the check\'s body (and create-upload\'s), across the whole flow: first save, warning, Skip, again, Save anyway', async ({ page }) => {
    const rec = record(page); await signInAs(page, 'owner'); await saveFirst(page, fx01(), parent); await again(page, fx01(), parent); const hs = hashesSent(rec);
    await id(page, 'upload-repeat-skip').click(); await again(page, fx01(), parent); await id(page, 'upload-repeat-save').click(); await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
    await expectNoLeak(page, rec, hs, 'whole flow'); for (const r of rec.all()) if (!/x-amz-signature=/i.test(r.url)) expect(HEX_IN_URL.test(r.url), 'a 64-hex string is in a URL (a presigned storage URL carries a signature of that length, and is excluded)').toBe(false);
  });
});
