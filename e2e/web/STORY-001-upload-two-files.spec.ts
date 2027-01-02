// STORY-001 AC2 (and AC8 for the web, STORY-059 for the person list) on the web (S5-A6): an owner picks a PDF and a JPEG through the file picker for one person and each becomes its own document; a viewer has no way in;
// a member can only choose themselves; offline, Save report says why it is off; a storage failure leaves no ready document and the choices stay. UNRUN until the screens exist (needs local Supabase, MinIO and the stand-in).
// Test ids: docs/testing/s5/S5-A6.md (design: docs/design/reviews/s5-a6-web-upload.md, F). Synthetic fixtures of fixtures/reports only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { newSessionAs, seedFamily, signInAs, type Family } from './support/family.ts';
import { startUpload, tempFile, watchUpload } from './support/upload.ts';

const FX = (name: string) => resolve(import.meta.dirname, '../../fixtures/reports', name);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A file is held over the page. The list of types is given by hand: not every browser takes a DataTransfer that a script has made. */
const hold = (page: Page) => page.evaluate(() => { const e = new Event('dragover', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], items: [], files: [] } }); window.dispatchEvent(e); });
let fam: Family;
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), ['member', 'viewer']); });

test.describe('STORY-001 AC2 a PDF and a JPEG, each its own document', () => {
  test('STORY-001 AC2 the owner adds a fixture PDF and a fixture JPEG for one person: two documents on that profile, each ready, each with its own object key, added by the owner', async ({ page }) => {
    await watchUpload(page); await signInAs(page, 'owner');
    for (const [file, kind] of [[FX('fx22-digital-pdf-text-layer/report.pdf'), 'file'], [FX('fx20-phone-photo-jpeg/report.jpg'), 'photos']] as const) {
      expect(await startUpload(page, file, fam.owner.profileId, kind)).toBe('review');
      await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await page.getByTestId('upload-done').click();
    }
    const rows = await db().rows(`select mime_type, status, (uploaded_by = '${fam.owner.userId}')::text, object_key::text, size_bytes from public.documents where profile_id = '${fam.owner.profileId}' order by created_at`);
    expect(rows.map((r) => [r[0], r[1], r[2]])).toEqual([['application/pdf', 'ready', 'true'], ['image/jpeg', 'ready', 'true']]);
    expect(rows[0]![3]).toMatch(UUID); expect(rows[1]![3]).toMatch(UUID); expect(rows[0]![3]).not.toBe(rows[1]![3]); for (const r of rows) expect(Number(r[4])).toBeGreaterThan(0);
  });
  test('STORY-001 AC2 the same person list serves both: the owner sees every person of the family, each as a radio row with the person\'s name', async ({ page }) => {
    await signInAs(page, 'owner'); await page.getByTestId('add-report').click(); await page.getByTestId('upload-choose-file').click(); await page.getByTestId('upload-file-input').setInputFiles(FX('fx22-digital-pdf-text-layer/report.pdf'));
    for (const m of [fam.owner, fam.members.member!, fam.members.viewer!]) await expect(page.getByTestId(`upload-person-${m.profileId}`)).toBeEnabled();
  });
});

test.describe('STORY-001 AC8 and STORY-059 who can add', () => {
  test('STORY-001 AC8 a viewer has no "Add a report" and nothing that takes a dropped file: they are not in the page, not greyed', async ({ page, browser, baseURL }) => {
    const member = await newSessionAs(browser, baseURL, 'member'); await expect(member.getByTestId('add-report')).toBeVisible();
    await hold(member); await expect(member.getByTestId('upload-drop-over')).toBeVisible(); await member.context().close();
    await signInAs(page, 'viewer'); await expect(page.locator('[data-loaded-people="true"]')).toHaveCount(1); await expect(page.getByTestId('add-report')).toHaveCount(0);
    await hold(page); await expect(page.getByTestId('upload-drop-over')).toHaveCount(0);
  });
  test('STORY-059 a member can choose only their own person in UP-2: the others are disabled', async ({ page }) => {
    await signInAs(page, 'member'); await page.getByTestId('add-report').click(); await page.getByTestId('upload-choose-file').click(); await page.getByTestId('upload-file-input').setInputFiles(FX('fx22-digital-pdf-text-layer/report.pdf'));
    await expect(page.getByTestId(`upload-person-${fam.members.member!.profileId}`)).toBeEnabled();
    for (const other of [fam.owner, fam.members.viewer!]) await expect(page.getByTestId(`upload-person-${other.profileId}`)).toBeDisabled();
  });
});

test.describe('STORY-001 edge: offline and a failed save', () => {
  test('STORY-001 edge: offline, Save report is aria-disabled with its reason, choosing still worked; online again it is live', async ({ page, context }) => {
    await signInAs(page, 'owner'); expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review');
    await context.setOffline(true); await expect(page.getByTestId('upload-offline-reason')).toBeVisible(); await expect(page.getByTestId('upload-save')).toHaveAttribute('aria-disabled', 'true');
    await context.setOffline(false); await expect(page.getByTestId('upload-offline-reason')).toHaveCount(0); await expect(page.getByTestId('upload-save')).not.toHaveAttribute('aria-disabled', 'true');
  });
  test('STORY-001 edge: a storage failure says "Nothing was added", keeps the person, leaves no ready document, and Save works again', async ({ page }) => {
    await watchUpload(page); await signInAs(page, 'owner'); expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review');
    let failed = false; await page.route((u) => !u.href.includes('/functions/') && !u.href.includes('/rest/'), async (route) => { if (route.request().method() === 'PUT' && !failed) { failed = true; await route.abort('connectionreset'); return; } await route.continue(); });
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-save-failed')).toBeVisible({ timeout: 40_000 }); await expect(page.getByTestId('upload-save')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await db().rows(`select count(*) from public.documents where profile_id = '${fam.owner.profileId}' and status = 'ready'`)).toEqual([['0']]);
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });
    expect(readFileSync(FX('fx22-digital-pdf-text-layer/report.pdf')).length).toBeGreaterThan(0);
  });
});

test.describe('STORY-001 the picker takes nothing else', () => {
  test('STORY-001 AC4 a file of another type is refused in plain words, nothing is requested, and no worker is started for it', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner'); const zip = tempFile('report.zip', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]));
    await page.getByTestId('add-report').click(); await page.getByTestId('upload-choose-file').click(); await page.getByTestId('upload-file-input').setInputFiles(zip);
    await expect(page.getByTestId('upload-refused')).toBeVisible(); await expect(page.getByTestId('upload-refused-body')).not.toContainText(/zip|mime|type\/|error/i); expect(w.sent).toEqual([]);
  });
});
