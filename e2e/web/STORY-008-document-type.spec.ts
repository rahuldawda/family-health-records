// STORY-008 AC-3 on the web (S5-A8): the review step "Check before saving" preselects the suggested type with the word Suggested, the person can change it to any of the nine in a sheet, and the saved document
// holds the type they left. The story lists only the mobile flow for AC-3; the design makes the type step identical on web, so this is its web counterpart (plan D3). AC-2 as the person sees it: each non-lab fixture
// is preselected as the type its expected.json names. UNRUN until the stack is up (needs local Supabase, MinIO and the stand-in). Test ids: docs/design/contracts/S5-A8.md. Words from the catalogue, values from the fixtures.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { startUpload } from './support/upload.ts';
import { FX, TYPE_KEYS, expectedOf, failTheSuggester, focusedId, fxFolder, reviewOf, rows, save, saveButton, seedWorld, typeWord, word } from './support/suggestions.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });
const unmatch = () => db().exec(`update public.documents set sha256 = encode(sha256((id::text || 'a')::bytea), 'hex'), source_sha256 = encode(sha256((id::text || 'b')::bytea), 'hex'), lab_or_hospital = 'Synthetic lab ' || id::text`); // S5-A9: a saved copy must not make the next add of the same file a repeat
const suggestedWord = word('upload.suggested');

test.describe('STORY-008 AC-3 the suggested type is preselected, marked, changeable and saved', () => {
  test('STORY-008 AC-3 upload fx01: the type is Lab report with Suggested; "Change" opens the nine; choosing Bill closes the sheet, removes Suggested and Save stores doc_type bill', async ({ page }) => {
    const w = await seedWorld(); const e = expectedOf('fx01').document;
    await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('lab_report'));
    expect(e.type).toBe('lab_report');
    await expect(page.getByTestId('upload-type-suggested')).toHaveText(suggestedWord);
    await expect(page.getByTestId('upload-type-help')).toHaveCount(0);
    // the chip is tied to that word, so a screen reader says "Lab report, Suggested"; the button shows "Change" and is named "Change type"
    await expect(page.getByTestId('upload-type-chip')).toHaveAccessibleDescription(suggestedWord);
    await expect(page.getByTestId('upload-type-change')).toHaveText(word('upload.personChange'));
    await expect(page.getByTestId('upload-type-change')).toHaveAccessibleName(word('upload.type.change'));
    await page.getByTestId('upload-type-change').click();
    const sheet = page.getByTestId('upload-type-sheet');
    await expect(sheet).toBeVisible();
    // nine rows, in the core's order, each a radio-role button; only the suggested one is checked
    const ids = await sheet.locator('[data-testid^="upload-type-option-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('upload-type-option-', '')));
    expect(ids).toEqual(TYPE_KEYS);
    for (const k of TYPE_KEYS) {
      const row = page.getByTestId(`upload-type-option-${k}`);
      await expect(row).toHaveAttribute('role', 'radio'); await expect(row).toHaveText(typeWord(k));
      await expect(row).toHaveAttribute('aria-checked', k === 'lab_report' ? 'true' : 'false');
      expect((await row.boundingBox())!.height, `${k} row height`).toBeGreaterThanOrEqual(36); // for a mouse (STORY-128)
    }
    await page.getByTestId('upload-type-option-bill').click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('bill'));
    await expect(page.getByTestId('upload-type-suggested')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-help')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-change'), 'focus returns to the control that opened the sheet').toBeFocused();
    expect(await rows(), 'nothing is saved before Save').toEqual([]);
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.patientA, type: 'bill', status: 'ready' })]);
  });

  test('STORY-008 AC-3 the sheet is keyboard-operable: arrows only move focus, Enter and Space choose and close, Escape closes with no change and focus returns to Change type', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
    await page.getByTestId('upload-type-change').focus(); await page.keyboard.press('Enter');
    await expect(page.getByTestId('upload-type-sheet')).toBeVisible();
    await expect(page.getByTestId('upload-type-option-lab_report'), 'focus starts on the chosen row').toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('upload-type-option-prescription')).toBeFocused();
    await expect(page.getByTestId('upload-type-sheet'), 'an arrow does not choose').toBeVisible();
    await expect(page.getByTestId('upload-type-option-lab_report')).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('upload-type-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('lab_report'));
    await expect(page.getByTestId('upload-type-suggested')).toBeVisible();
    expect(await focusedId(page)).toBe('upload-type-change');
    await page.keyboard.press('Enter');
    await page.getByTestId('upload-type-option-vaccination').focus(); await page.keyboard.press('Enter');
    await expect(page.getByTestId('upload-type-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('vaccination'));
    await page.getByTestId('upload-type-change').press('Enter');
    await page.getByTestId('upload-type-option-insurance_policy').focus(); await page.keyboard.press('Space');
    await expect(page.getByTestId('upload-type-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('insurance_policy'));
    await page.getByTestId('upload-type-change').press('Enter');
    await page.getByTestId('upload-type-close').click();
    await expect(page.getByTestId('upload-type-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('insurance_policy'));
  });

  test('STORY-008 AC-3 every one of the nine types can be chosen and saved: the database accepts each key the core lists', async ({ page }) => {
    const w = await seedWorld();
    await signInAs(page, 'owner');
    for (const k of TYPE_KEYS) {
      expect(await startUpload(page, FX(fxFolder('fx22')), w.patientA)).toBe('review');
      await page.getByTestId('upload-type-change').click(); await page.getByTestId(`upload-type-option-${k}`).click();
      await save(page); await page.getByTestId('upload-done').click(); await unmatch();
    }
    await expect.poll(async () => (await rows()).map((r) => r.type)).toEqual(TYPE_KEYS);
  });
});

test.describe('STORY-008 AC-2 the type the person sees on each fixture', () => {
  test('STORY-008 AC-2 each non-lab fixture with a text layer opens with its expected type chosen and marked Suggested (Other for the plain letter)', async ({ page }) => {
    const world = await seedWorld();
    await signInAs(page, 'owner');
    const wanted = ['fx28', 'fx29', 'fx30', 'fx31', 'fx32', 'fx33', 'fx37'];
    for (const short of wanted) {
      const e = expectedOf(short).document;
      // fx28 prints Test Patient B: the owner chooses that person so the review has no name question in the way
      const person = short === 'fx28' ? world.patientB : world.patientA;
      expect(await startUpload(page, FX(fxFolder(short)), person), short).toBe('review');
      await expect(page.getByTestId('upload-type-chip'), `${short}: the preselected type`).toHaveText(typeWord(e.type));
      await expect(page.getByTestId('upload-type-suggested'), `${short}: marked`).toHaveText(suggestedWord);
      await page.getByTestId('upload-cancel').click(); await expect(page.getByTestId('add-report')).toBeEnabled();
    }
  });

  test('STORY-008 AC-2 fx27 (a photo of a handwritten prescription, nothing to read): the type is Other and Save is enabled; the person may choose another type', async ({ page }) => {
    const w = await seedWorld();
    await signInAs(page, 'owner');
    expect(await startUpload(page, FX(fxFolder('fx27'), 'report.jpg'), w.patientA, 'photos')).toBe('review');
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('other'));
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('upload-type-change').click(); await page.getByTestId('upload-type-option-prescription').click();
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ type: 'prescription' })]);
  });

  test('STORY-008 AC-2 edge: the suggester failed, so no type is preselected: the chip says "Choose a type", Save is off with "Choose a type first", and choosing any type turns Save on', async ({ page }) => {
    const w = await seedWorld(); await failTheSuggester(page);
    await reviewOf(page, FX(fxFolder('fx01')), w.patientA);
    await expect(page.getByTestId('upload-type-chip')).toHaveText(word('upload.type.choose'));
    await expect(page.getByTestId('upload-type-suggested')).toHaveCount(0);
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('upload-save-reason')).toHaveText(word('upload.type.reason'));
    await saveButton(page).click({ force: true }); expect(await rows(), 'a press on the blocked Save saves nothing').toEqual([]);
    await page.getByTestId('upload-type-change').click();
    for (const k of TYPE_KEYS) await expect(page.getByTestId(`upload-type-option-${k}`)).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('upload-type-option-discharge_summary').click();
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ type: 'discharge_summary' })]);
  });
});
