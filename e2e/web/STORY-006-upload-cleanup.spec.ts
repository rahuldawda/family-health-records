// STORY-006 R7 (security review of S5-A6, non-protected): the blob URL and browser-storage checks after a CANCELLED and after a REFUSED upload, each on its own (the protected spec checks them once, after all three flows).
// Synthetic fixtures only. Needs the local stack (docs/testing/s5/S5-A6.md).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs, type Family } from './support/family.ts';
import { browserStorage, startUpload, tempFile, watchUpload } from './support/upload.ts';

const FX = (name: string) => resolve(import.meta.dirname, '../../fixtures/reports', name);
let fam: Family;
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), []); });

async function clean(page: import('@playwright/test').Page, w: Awaited<ReturnType<typeof watchUpload>>) {
  const b = await w.blobs(); expect(new Set(b.revoked).size, 'every blob URL made is revoked').toBe(new Set(b.made).size); for (const u of b.made) expect(b.revoked).toContain(u);
  const kept = await browserStorage(page); for (const s of ['Hemoglobin', 'Cholesterol', 'Synthetic Patient', readFileSync(FX('fx22-digital-pdf-text-layer/report.pdf')).toString('latin1').slice(0, 8)]) expect(kept, s).not.toContain(s);
}

test.describe('STORY-006 R7 each way out of the flow leaves nothing behind', () => {
  test('STORY-006 R7 a cancelled upload: blob URLs made equal revoked, and the browser keeps no file text or bytes', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner');
    expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review'); await page.getByTestId('upload-cancel').click(); await expect(page.getByTestId('add-report')).toBeEnabled();
    await clean(page, w);
  });
  test('STORY-006 R7 a completed upload: blob URLs made equal revoked, and the browser keeps no file text or bytes', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner');
    expect(await startUpload(page, FX('fx22-digital-pdf-text-layer/report.pdf'), fam.owner.profileId)).toBe('review'); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await page.getByTestId('upload-done').click();
    await clean(page, w);
  });
  test('STORY-006 R7 a refused upload: blob URLs made equal revoked, and the browser keeps no file text or bytes', async ({ page }) => {
    const w = await watchUpload(page); await signInAs(page, 'owner');
    expect(await startUpload(page, tempFile('not-a-report.pdf', Buffer.from('this is not a pdf, it is a note\n')), fam.owner.profileId)).toBe('refused'); await page.getByTestId('upload-cancel').click(); await expect(page.getByTestId('add-report')).toBeEnabled();
    await clean(page, w);
  });
});
