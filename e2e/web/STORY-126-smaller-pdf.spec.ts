// STORY-126 on the web, through the real upload: the app's own workers and the browser's own JPEG decoder make a PDF smaller, and the file that is stored is that one. The rules themselves (kinds of picture, limits, hostile
// files, the floor in every case) are proven in packages/core/test/STORY-126.smaller-pdf.test.ts; only a browser can prove that its decoder, its canvas and the content security policy of the build let it happen.
// The scan has a grey picture and no second copy of anything, so it gets smaller only if the browser really opened the picture. Runs in Chromium, Firefox and WebKit. Synthetic files, made here. Only sizes and names of checks are in a message.
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { SETTINGS } from '../../packages/core/src/pdf/shrink.ts';
import { jpegsOf, letterheadReport, placedText, scannedReport } from '../../packages/core/test/helpers/heavy-pdfs.ts';
import { ACTIVE_NAMES, namesIn } from '../../packages/core/test/helpers/pdf-scan.ts';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs, type Family } from './support/family.ts';
import { startUpload, tempFile, watchUpload } from './support/upload.ts';

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
const LEAST_PPI = 200; const A4_WIDTH = 595;
let fam: Family;
test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), []); });

const FILES: [string, () => Promise<Uint8Array>, number][] = [
  ['a grey scan at 300 ppi', () => scannedReport(1, 300, 1), 1],
  ['two typed pages over a letterhead, each with its own copy', () => letterheadReport(2), 3],
];
for (const [name, make, components] of FILES) {
  test(`STORY-126 AC1 AC2 AC3 AC5 ${name}: saved without a question, less than half the size, the same text in the same place, a picture over the floor, nothing active, and no "Not optimised"`, async ({ page }) => {
    const picked = await make(); const w = await watchUpload(page); await signInAs(page, 'owner');
    expect(await startUpload(page, tempFile('report.pdf', picked), fam.owner.profileId)).toBe('review');
    await expect(page.getByTestId('upload-made-smaller')).toBeVisible(); await expect(page.getByTestId('upload-not-optimised')).toHaveCount(0);
    await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });

    const puts = w.sent.filter((s) => s.kind === 'put'); expect(puts, 'one object is stored').toHaveLength(1); const stored = new Uint8Array(puts[0]!.body!);
    expect(stored.length).toBeLessThan(picked.length / 2);
    const row = (await db().rows(`select sha256, source_sha256, size_bytes::text, labels::text, status from public.documents where profile_id = '${fam.owner.profileId}'`))[0]!;
    expect(row, 'the row describes the smaller file, and remembers the picked one').toEqual([sha(stored), sha(picked), String(stored.length), '{}', 'ready']);

    expect(await placedText(stored)).toEqual(await placedText(picked)); expect(namesIn(stored, ACTIVE_NAMES)).toEqual([]);
    const pictures = await jpegsOf(stored); expect(pictures, 'one picture, and it is still a picture of its own').toHaveLength(1); const ppi = (pictures[0]!.width * 72) / A4_WIDTH;
    expect(ppi).toBeGreaterThanOrEqual(SETTINGS.page.ppi); expect(ppi).toBeGreaterThanOrEqual(LEAST_PPI); expect(pictures[0]!.components, 'grey stays grey, colour stays colour').toBe(components);
    expect(pictures[0]!.size, 'the browser opened it and it was written again').toBeLessThan((await jpegsOf(picked))[0]!.size * 0.75);
  });
}
