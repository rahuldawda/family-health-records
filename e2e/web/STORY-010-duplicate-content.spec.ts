// STORY-010 AC-4 on the web (qa-lead): the digital report is saved for Fixture Parent; another file of the same report is then added. Before anything is saved UP-7 says a report from that lab on that date
// with the same values is already saved, with "Skip" and "Save anyway". Standard look: in Calm the lab is not saved, so there is nothing to compare. Synthetic fixtures and people only.
// The photo-of-the-print half of the story needs OCR (S6-A1); in v1 the second file is a re-issued copy of fx01 with one added line
// (fixtures/generator/reissue.mjs): fx36 differs only in metadata, which the upload removes, so the app rightly takes it for the same file.
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, seedFamily, signInAs, type Family } from './support/family.ts';
import { FX, fxFolder } from './support/suggestions.ts';
import { again, documentCount, documentsOf, record, saveFirst } from './support/duplicates.ts';

const fx = (short: string) => FX(fxFolder(short));
const SECOND = join(import.meta.dirname, '../../fixtures/duplicates/fx01-reissued/report.pdf');
const PARENT = 'Fixture Parent';
const SENTENCE = 'A report from Example Diagnostics Lab on 14 Mar 2026 with the same values is already saved.';
let fam: Family; let parent: string;
test.beforeEach(async () => {
  requireEnv(); test.setTimeout(300_000);
  fam = await seedFamily(db(), ['member']); parent = await addManagedAdult(db(), fam, { name: PARENT, dob: OLD_DOB });
});
const id = (page: Page, t: string) => page.getByTestId(t);
const valueCount = async (): Promise<number> => Number((await db().rows('select count(*) from public.lab_values'))[0]![0]);
/** the owner saves fx01 for the parent */
async function first(page: Page): Promise<void> { await signInAs(page, 'owner'); await saveFirst(page, fx('fx01'), parent); expect(await valueCount(), 'the first report has stored values').toBeGreaterThan(0); }

test('STORY-010 AC-4 web: another file of a saved report: before saving, the sentence with the lab and date, "Skip" and "Save anyway", and nothing created yet', async ({ page }) => {
  const rec = record(page); await first(page); const mark = rec.mark();
  await again(page, SECOND, parent);
  await expect(id(page, 'upload-repeat-content')).toHaveText(SENTENCE);
  await expect(id(page, 'upload-repeat-same'), 'it is another file, not the same one').toHaveCount(0);
  await expect(id(page, 'upload-repeat-skip')).toHaveText('Skip');
  await expect(id(page, 'upload-repeat-save')).toHaveText('Save anyway');
  expect(rec.creates(mark), 'the warning comes before anything is saved').toHaveLength(0);
});

test('STORY-010 AC-4 web: Skip adds no report and no value', async ({ page }) => {
  await first(page); const docs = await documentCount(); const values = await valueCount();
  await again(page, SECOND, parent);
  await expect(id(page, 'upload-repeat-content')).toBeVisible();
  await id(page, 'upload-repeat-skip').click();
  await expect(id(page, 'upload-skipped')).toBeVisible();
  expect(await documentCount()).toBe(docs);
  expect(await valueCount()).toBe(values);
});

test('STORY-010 AC-4 web: Save anyway saves the second file', async ({ page }) => {
  await first(page);
  await again(page, SECOND, parent);
  await expect(id(page, 'upload-repeat-content')).toBeVisible();
  await expect(id(page, 'upload-repeat-same'), 'the premise: the same-file warning is absent').toHaveCount(0);
  await id(page, 'upload-repeat-save').click();
  await expect(id(page, 'upload-saved')).toBeVisible({ timeout: 40_000 });
  const saved = await documentsOf(parent);
  expect(saved.map((d) => d.status)).toEqual(['ready', 'ready']);
  expect(saved[0]!.sha, 'the premise: two different files are stored').not.toBe(saved[1]!.sha);
});

test('STORY-010 AC-4 web: the very same file still gets the same-file warning, one warning only', async ({ page }) => {
  await first(page);
  await again(page, fx('fx01'), parent);
  await expect(id(page, 'upload-repeat-same')).toBeVisible();
  await expect(id(page, 'upload-repeat-content')).toHaveCount(0);
});

test('STORY-010 AC-2 AC-4 web: the same day at another lab is not flagged', async ({ page }) => {
  await first(page);
  await again(page, fx('fx23'), parent);
  await expect(id(page, 'upload-save')).toBeVisible();
  await expect(id(page, 'upload-repeat')).toHaveCount(0);
});

// Q7, working interpretation: the chosen person's reports only
test('STORY-010 AC-4 web: the same content for another person is not flagged', async ({ page }) => {
  await first(page);
  await again(page, SECOND, fam.owner.profileId);
  await expect(id(page, 'upload-save')).toBeVisible();
  await expect(id(page, 'upload-repeat')).toHaveCount(0);
});
