// STORY-011 AC-5, AC-6, AC-7 on the web (S5-A8): the confirm step "Check before saving" (UP-7) with the suggested date, lab and doctor, the person line and the name question, in Standard and in Calm, the Save
// reasons, the offline line, the empty and failed states, the focus order, and the privacy of what is read (security 2.2). Everything an expected value or a word is read from the fixture's expected.json and
// the English catalogue, never typed here. UNRUN until the stack is up (needs local Supabase, MinIO and the stand-in). Test ids: docs/design/contracts/S5-A8.md; plan: docs/testing/s5/S5-A8.md.
// The failing suggester (OPEN-2): the E2E build reads `window.__FHR_E2E_SUGGEST_FAIL__` (set by failTheSuggester) when it makes the suggestions. Synthetic fixtures only.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { CHILD_DOB, addChild, signInAs } from './support/family.ts';
import { startUpload, tempFile, browserStorage } from './support/upload.ts';
import {
  FX, TYPE_KEYS, boxesOf, dateBoxes, domOrder, expectedOf, failTheSuggester, focusedId, fxFolder, reviewOf, rows, save, saveButton, seedWorld, textPdf, typeDateBoxes, typeWord, word,
} from './support/suggestions.ts';

test.beforeEach(() => { requireEnv(); test.setTimeout(240_000); });

const fx01 = () => FX(fxFolder('fx01'));
const fx21 = () => FX(fxFolder('fx21'));
const suggestedWord = word('upload.suggested');
const hasNo = async (page: Page, ids: string[]) => { for (const id of ids) await expect(page.getByTestId(id), id).toHaveCount(0); };
const reasonOf = (page: Page) => page.getByTestId('upload-save-reason');
const unmatch = () => db().exec(`update public.documents set sha256 = encode(sha256((id::text || 'a')::bytea), 'hex'), source_sha256 = encode(sha256((id::text || 'b')::bytea), 'hex')`); // S5-A9: a saved copy must not make the next add of the same file a repeat

test.describe('STORY-011 AC-5 AC-6 the date, lab and doctor are suggested, editable, and saved only on Save (Standard)', () => {
  test('STORY-011 AC-5 AC-6 fx01 prefills the date, lab and doctor of expected.json, each with the word Suggested; the person line has none; editing a field removes its word; nothing is saved before Save, and Save stores the edited values', async ({ page }) => {
    const w = await seedWorld(); const e = expectedOf('fx01').document;
    await reviewOf(page, fx01(), w.patientA);
    // the person is the one chosen on UP-2, with no Suggested word of its own
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));
    await expect(page.getByTestId('upload-person-line')).not.toContainText(suggestedWord);
    await hasNo(page, ['upload-person-suggested', 'upload-name-banner', 'upload-name-kept']);
    // the type is suggested (STORY-008 has the detail)
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord(e.type));
    // the three fields hold the fixture's values, each with its word
    expect(await dateBoxes(page)).toEqual(boxesOf(e.date));
    await expect(page.getByTestId('upload-lab')).toHaveValue(e.lab_name);
    await expect(page.getByTestId('upload-doctor')).toHaveValue(e.doctor);
    for (const id of ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested']) await expect(page.getByTestId(id)).toHaveText(suggestedWord);
    // nothing is saved yet: not a row, not even an unfinished one
    expect(await rows()).toEqual([]);
    // editing a field removes only its own word
    await page.getByTestId('upload-lab').fill('Edited Lab Name');
    await expect(page.getByTestId('upload-lab-suggested')).toHaveCount(0);
    await expect(page.getByTestId('upload-date-suggested')).toBeVisible(); await expect(page.getByTestId('upload-doctor-suggested')).toBeVisible();
    await page.getByTestId('upload-doctor').fill('Dr. Edited Name');
    await expect(page.getByTestId('upload-doctor-suggested')).toHaveCount(0);
    await page.getByTestId('upload-date-day').fill('15');
    await expect(page.getByTestId('upload-date-suggested')).toHaveCount(0);
    expect(await rows(), 'still nothing is saved after editing').toEqual([]);
    await save(page);
    await expect.poll(rows, 'the saved row holds the edited values and the suggested type').toEqual([{ profileId: w.patientA, type: e.type, date: `${boxesOf(e.date).year}-${e.date.slice(5, 7)}-15`, lab: 'Edited Lab Name', doctor: 'Dr. Edited Name', status: 'ready' }]);
  });

  test('STORY-011 AC-5 AC-6 untouched suggestions are saved as suggested: the row holds exactly the fixture\'s date, lab, doctor and type', async ({ page }) => {
    const w = await seedWorld(); const e = expectedOf('fx01').document;
    await reviewOf(page, fx01(), w.patientA);
    await save(page);
    await expect.poll(rows).toEqual([{ profileId: w.patientA, type: e.type, date: e.date, lab: e.lab_name, doctor: e.doctor, status: 'ready' }]);
  });

  test('STORY-011 AC-3 AC-6 fx38 prints three dates: the suggested date is the collection date and the saved row holds it', async ({ page }) => {
    const w = await seedWorld(); const e = expectedOf('fx38').document as unknown as { dates: { collection: string; reporting: string; printed: string } };
    await reviewOf(page, FX(fxFolder('fx38')), w.patientA);
    expect(await dateBoxes(page)).toEqual(boxesOf(e.dates.collection));
    expect(await dateBoxes(page)).not.toEqual(boxesOf(e.dates.reporting)); expect(await dateBoxes(page)).not.toEqual(boxesOf(e.dates.printed));
    await save(page);
    await expect.poll(async () => (await rows())[0]?.date).toBe(e.dates.collection);
  });

  test('STORY-011 AC-6 a typed 31/02/2019 shows the shared date message and blocks Save with "Check the date of report"; fixing it unblocks Save', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    await typeDateBoxes(page, { day: '31', month: '2', year: '2019' }); await page.getByTestId('upload-date-year').blur();
    await expect(page.getByTestId('upload-date-error')).toHaveText(word('family.dob.notADate'));
    await expect(page.getByTestId('upload-date-day')).toHaveAttribute('aria-invalid', 'true');
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(reasonOf(page)).toHaveText(word('upload.date.reason'));
    await expect(saveButton(page)).toHaveAttribute('aria-describedby', /upload-save-reason/);
    await saveButton(page).click({ force: true }); // a press on a blocked Save changes nothing and saves nothing
    expect(await rows()).toEqual([]);
    await typeDateBoxes(page, { day: '28', month: '2', year: '2019' });
    await expect(page.getByTestId('upload-date-error')).toHaveCount(0);
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 AC-6 a partly filled date gets the shared message for the first box that is wrong: day, then month, then year; 13 for a month and 32 for a day are refused', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    const cases: Array<[{ day: string; month: string; year: string }, string]> = [
      [{ day: '', month: '3', year: '2019' }, 'family.dob.day'], [{ day: '32', month: '3', year: '2019' }, 'family.dob.day'],
      [{ day: '5', month: '', year: '' }, 'family.dob.month'], [{ day: '5', month: '13', year: '2019' }, 'family.dob.month'],
      [{ day: '5', month: '3', year: '' }, 'family.dob.year'], [{ day: '5', month: '3', year: '19' }, 'family.dob.year'],
    ];
    for (const [d, key] of cases) {
      await typeDateBoxes(page, d); await page.getByTestId('upload-date-year').blur();
      await expect(page.getByTestId('upload-date-error'), JSON.stringify(d)).toHaveText(word(key));
      await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    }
  });

  test('STORY-011 AC-6 an empty date does not block Save (the report is saved undated), and the date field says nothing', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    await typeDateBoxes(page, { day: '', month: '', year: '' }); await page.getByTestId('upload-date-year').blur();
    await expect(page.getByTestId('upload-date-error')).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(async () => (await rows())[0]?.date).toBe('');
  });

  test('STORY-011 AC-6 a typed date after today shows "The date of report cannot be in the future." and blocks Save', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    await typeDateBoxes(page, { day: '1', month: '1', year: '2999' }); await page.getByTestId('upload-date-year').blur();
    await expect(page.getByTestId('upload-date-error')).toHaveText(word('upload.date.future'));
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(reasonOf(page)).toHaveText(word('upload.date.reason'));
  });

  test('STORY-011 AC-6 the date is three numeric boxes in one group with a legend, never a native date input, and the boxes and their words are tied to the "Suggested" words for a screen reader', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
    for (const f of ['day', 'month', 'year']) await expect(page.getByTestId(`upload-date-${f}`)).toHaveAttribute('inputmode', 'numeric');
    const set = page.locator('fieldset', { has: page.getByTestId('upload-date-day') });
    await expect(set.locator('legend')).toHaveText(word('upload.date.legend'));
    await expect(set).toHaveAccessibleDescription(new RegExp(suggestedWord));
    await expect(page.getByTestId('upload-lab')).toHaveAccessibleDescription(suggestedWord);
    await expect(page.getByTestId('upload-doctor')).toHaveAccessibleDescription(suggestedWord);
    await expect(page.getByTestId('upload-lab')).toHaveAccessibleName(word('upload.lab'));
    await expect(page.getByTestId('upload-doctor')).toHaveAccessibleName(word('upload.doctor'));
    await page.getByTestId('upload-lab').fill('x');
    await expect(page.getByTestId('upload-lab')).not.toHaveAccessibleDescription(suggestedWord);
  });
});

test.describe('STORY-011 AC-7 the name on the report is a question, never a switch (Standard)', () => {
  test('STORY-011 AC-7 chosen person Ravi, the report names Test Patient A: the banner asks, the person line still says Ravi, Save waits for an answer, "Yes, keep Ravi" answers it, and the document is Ravi\'s', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.ravi);
    const banner = page.getByTestId('upload-name-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(word('upload.nameMismatch', { named: 'Test Patient A', chosen: 'Ravi Fixture' }));
    await expect(banner).not.toHaveAttribute('role', 'alert');
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Ravi Fixture' }));
    await expect(page.getByTestId('upload-name-keep')).toHaveText(word('upload.nameKeep', { chosen: 'Ravi Fixture' }));
    await expect(page.getByTestId('upload-name-change')).toHaveText(word('upload.nameChange'));
    // neither button is pre-chosen: focus is on neither, and Save is off with the reason
    expect(['upload-name-keep', 'upload-name-change']).not.toContain(await focusedId(page));
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(reasonOf(page)).toHaveText(word('upload.nameAnswer'));
    await saveButton(page).click({ force: true }); // a press on a blocked Save saves nothing
    expect(await rows()).toEqual([]);
    await page.getByTestId('upload-name-keep').click();
    await expect(page.getByTestId('upload-name-kept')).toHaveText(word('upload.nameKept', { chosen: 'Ravi Fixture' }));
    await expect(page.getByTestId('upload-name-kept')).toBeFocused();
    await expect(banner).toHaveCount(0);
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Ravi Fixture' }));
    await page.keyboard.press('Tab');
    await expect(saveButton(page), 'Save is the next stop after the answer').toBeFocused();
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.ravi, status: 'ready' })]);
    expect((await rows()).filter((r) => r.profileId === w.patientA)).toEqual([]);
  });

  test('STORY-011 AC-7 "Change person" in the banner opens the people sheet; choosing the named person clears the banner with no question, the person line follows, focus goes to the person line, and the document is Test Patient A\'s', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.ravi);
    await page.getByTestId('upload-name-change').click();
    await expect(page.getByTestId('upload-person-sheet')).toBeVisible();
    await page.getByTestId(`upload-person-${w.patientA}`).check();
    await page.getByTestId('upload-continue').click();
    await expect(page.getByTestId('upload-person-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-name-banner')).toHaveCount(0);
    await expect(page.getByTestId('upload-name-kept')).toHaveCount(0);
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));
    await expect(page.getByTestId('upload-person-line')).toBeFocused();
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.patientA })]);
  });

  test('STORY-011 AC-7 the person button at the top re-runs the match: choosing a third person who is not the named one brings the banner back, announced and focused; closing the sheet changes nothing', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.patientA);
    await expect(page.getByTestId('upload-name-banner')).toHaveCount(0);
    await page.getByTestId('upload-person-change').click();
    await expect(page.getByTestId('upload-person-sheet')).toBeVisible();
    await page.getByTestId('upload-people-close').click();
    await expect(page.getByTestId('upload-person-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-person-change'), 'closing a sheet returns focus to its opener').toBeFocused();
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));
    await page.getByTestId('upload-person-change').click();
    await page.getByTestId(`upload-person-${w.patientB}`).check(); await page.getByTestId('upload-continue').click();
    await expect(page.getByTestId('upload-name-banner')).toContainText(word('upload.nameMismatch', { named: 'Test Patient A', chosen: 'Test Patient B' }));
    await expect(page.getByTestId('upload-name-banner')).toBeFocused();
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient B' }));
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    // a person change after "keep" asks again
    await page.getByTestId('upload-name-keep').click(); await expect(page.getByTestId('upload-name-kept')).toBeVisible();
    await page.getByTestId('upload-person-change').click();
    await page.getByTestId(`upload-person-${w.ravi}`).check(); await page.getByTestId('upload-continue').click();
    await expect(page.getByTestId('upload-name-banner')).toContainText(word('upload.nameMismatch', { named: 'Test Patient A', chosen: 'Ravi Fixture' }));
    await expect(page.getByTestId('upload-name-kept')).toHaveCount(0);
  });

  test('STORY-011 AC-4 AC-7 when no allowed person bears the name on the report there is no banner and no person is suggested', async ({ page }) => {
    const w = await seedWorld({ omitA: true });
    await reviewOf(page, fx01(), w.ravi);
    await hasNo(page, ['upload-name-banner', 'upload-name-keep', 'upload-name-kept', 'upload-save-reason']);
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Ravi Fixture' }));
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.ravi })]);
  });

  test('STORY-011 AC-4 AC-7 (OPEN-8) two allowed people bear the name on the report: no banner, no person suggested, not the first of them', async ({ page }) => {
    const w = await seedWorld({ twoAs: true });
    await reviewOf(page, fx01(), w.ravi);
    await hasNo(page, ['upload-name-banner', 'upload-name-keep', 'upload-name-kept', 'upload-save-reason']);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 AC-4 security 2.6 a member who may add only for themselves gets no banner naming someone else, and the other person\'s name is nowhere on the page', async ({ page }) => {
    const w = await seedWorld({ roles: ['member'] });
    const me = w.fam.members.member!;
    await signInAs(page, 'member');
    expect(await startUpload(page, fx01(), me.profileId)).toBe('review');
    await expect(page.getByTestId('upload-review-title')).toBeVisible();
    await hasNo(page, ['upload-name-banner']);
    await expect(page.locator('body')).not.toContainText('Test Patient A');
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: me.name }));
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 AC-7 the people sheet lists a child still waiting for the owner disabled with "Consent needed first", and the report naming that child gives no banner', async ({ page }) => {
    // no allowed person is named Test Patient A; a child who is, and who still waits for the owner, is the only one who bears the printed name
    const w = await seedWorld({ roles: ['caregiver'], omitA: true });
    const kid = await addChild(db(), w.fam, { name: 'Test Patient A', dob: CHILD_DOB(), by: 'caregiver', approved: false });
    await reviewOf(page, fx01(), w.ravi);
    await hasNo(page, ['upload-name-banner']);
    await page.getByTestId('upload-person-change').click();
    await expect(page.getByTestId(`upload-person-${kid}`)).toBeDisabled();
    await expect(page.getByTestId('upload-person-sheet')).toContainText(word('upload.personNeedsConsent'));
  });
});

test.describe('STORY-011 empty, failed and offline states (Standard)', () => {
  test('STORY-011 empty fx21 (a scan with no text layer): no field is suggested, no "Suggested" word, no banner, the type is Other, and Save is enabled and saves empty fields', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx21(), w.patientA);
    await hasNo(page, ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-name-banner', 'upload-save-reason']);
    expect(await dateBoxes(page)).toEqual({ day: '', month: '', year: '' });
    await expect(page.getByTestId('upload-lab')).toHaveValue(''); await expect(page.getByTestId('upload-doctor')).toHaveValue('');
    await expect(page.getByTestId('upload-suggest'), 'the Suggestions region is there even when every field is empty').toBeVisible();
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('other'));
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(rows).toEqual([{ profileId: w.patientA, type: 'other', date: '', lab: '', doctor: '', status: 'ready' }]);
  });

  test('STORY-011 empty a photo of a handwritten prescription (fx27): the app does not read it, nothing is suggested, Save is enabled', async ({ page }) => {
    const w = await seedWorld();
    await signInAs(page, 'owner');
    expect(await startUpload(page, FX(fxFolder('fx27'), 'report.jpg'), w.patientA, 'photos')).toBe('review');
    await hasNo(page, ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-name-banner']);
    await expect(page.getByTestId('upload-no-ocr')).toBeVisible();
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 failed: the suggester failed, so the fields are empty with no "Suggested" word, no banner and no error text; no type is chosen, so Save is off with "Choose a type first" until one is chosen', async ({ page }) => {
    const w = await seedWorld(); await failTheSuggester(page);
    await reviewOf(page, fx01(), w.patientA);
    await hasNo(page, ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-type-suggested', 'upload-name-banner']);
    await expect(page.locator('[role="alert"]')).toHaveCount(0);
    expect(await dateBoxes(page)).toEqual({ day: '', month: '', year: '' });
    await expect(page.getByTestId('upload-lab')).toHaveValue('');
    await expect(page.getByTestId('upload-type-chip')).toHaveText(word('upload.type.choose'));
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(reasonOf(page)).toHaveText(word('upload.type.reason'));
    await page.getByTestId('upload-type-change').click();
    await page.getByTestId('upload-type-option-bill').click();
    await expect(page.getByTestId('upload-type-chip')).toHaveText(typeWord('bill'));
    await expect(page.getByTestId('upload-type-suggested')).toHaveCount(0);
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ type: 'bill', date: '', lab: '', doctor: '' })]);
  });

  test('STORY-011 AC-6 two blockers: with no type chosen and a bad date, the one reason line names the type first, then the date once the type is chosen; fixing the date removes it', async ({ page }) => {
    const w = await seedWorld(); await failTheSuggester(page);
    await reviewOf(page, fx01(), w.patientA);
    await typeDateBoxes(page, { day: '31', month: '2', year: '2019' }); await page.getByTestId('upload-date-year').blur();
    await expect(page.getByTestId('upload-date-error')).toBeVisible();
    await expect(reasonOf(page)).toHaveCount(1);
    await expect(reasonOf(page)).toHaveText(word('upload.type.reason'));
    await page.getByTestId('upload-type-change').click(); await page.getByTestId('upload-type-option-lab_report').click();
    await expect(reasonOf(page)).toHaveText(word('upload.date.reason'));
    await typeDateBoxes(page, { day: '28', month: '2', year: '2019' });
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 AC-6 two blockers: a bad date and an unanswered name question: the reason names the date, then the name question once the date is fixed; Save follows the answer', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.ravi);
    await typeDateBoxes(page, { day: '31', month: '2', year: '2019' }); await page.getByTestId('upload-date-year').blur();
    await expect(reasonOf(page)).toHaveCount(1);
    await expect(reasonOf(page)).toHaveText(word('upload.date.reason'));
    await typeDateBoxes(page, { day: '28', month: '2', year: '2019' });
    await expect(reasonOf(page)).toHaveText(word('upload.nameAnswer'));
    await page.getByTestId('upload-name-keep').click();
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 offline: the suggestions still appear (they are made on the device) and Save is off with the offline line; with the banner open too, both lines show, the offline one first; coming back online removes only the offline line', async ({ page }) => {
    const w = await seedWorld(); const e = expectedOf('fx01').document;
    await reviewOf(page, fx01(), w.ravi);
    await page.context().setOffline(true);
    await expect(page.getByTestId('upload-offline-reason')).toHaveText(word('upload.offlineSave'));
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('upload-lab')).toHaveValue(e.lab_name);
    await expect(page.getByTestId('upload-name-banner')).toBeVisible();
    await expect(reasonOf(page)).toHaveText(word('upload.nameAnswer'));
    expect(await domOrder(page, ['upload-offline-reason', 'upload-save-reason', 'upload-save'])).toEqual(['upload-offline-reason', 'upload-save-reason', 'upload-save']);
    await expect(saveButton(page)).toHaveAttribute('aria-describedby', /upload-offline-reason.*upload-save-reason|upload-save-reason.*upload-offline-reason/);
    await page.context().setOffline(false);
    await expect(page.getByTestId('upload-offline-reason')).toHaveCount(0);
    await expect(reasonOf(page)).toHaveText(word('upload.nameAnswer'));
    await page.getByTestId('upload-name-keep').click();
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });
});

test.describe('STORY-011 AC-5 AC-6 AC-7 in Calm', () => {
  test('STORY-011 AC-5 Calm shows the person line with its Change button, the date line with its Suggested word, and Save; no type chip row, no lab, no doctor; and the lab and doctor, never shown, are not saved (TL decision D5)', async ({ page }) => {
    const w = await seedWorld({ calm: true }); const e = expectedOf('fx01').document; await unmatch();
    await reviewOf(page, fx01(), w.patientA);
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));
    await expect(page.getByTestId('upload-person-change')).toBeVisible();
    await expect(page.getByTestId('upload-date-line')).toContainText(word('upload.date.calmLine', { date: '' }).replace(/\s+$/, ''));
    await expect(page.getByTestId('upload-date-line')).toContainText(boxesOf(e.date).year);
    await expect(page.getByTestId('upload-date-suggested')).toHaveText(suggestedWord);
    await expect(page.getByTestId('upload-date-change')).toBeVisible();
    await hasNo(page, ['upload-type-chip', 'upload-type-change', 'upload-lab', 'upload-doctor', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-type-question', 'upload-date-day', 'upload-name-banner']);
    await save(page);
    await expect.poll(rows).toEqual([{ profileId: w.patientA, type: e.type, date: e.date, lab: '', doctor: '', status: 'ready' }]);
  });

  test('STORY-011 AC-6 Calm date: Change opens a dialog titled "Date of report" with the three boxes; a bad date keeps it open with the shared message; Done saves the new date, removes "Suggested" and returns focus; Escape closes with no change', async ({ page }) => {
    const w = await seedWorld({ calm: true }); const e = expectedOf('fx01').document;
    await reviewOf(page, fx01(), w.patientA);
    await page.getByTestId('upload-date-change').click();
    const sheet = page.getByTestId('upload-date-sheet');
    await expect(sheet).toBeVisible(); await expect(sheet).toContainText(word('upload.date.legend'));
    expect(await dateBoxes(page)).toEqual(boxesOf(e.date));
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('upload-date-change')).toBeFocused();
    await expect(page.getByTestId('upload-date-suggested'), 'Escape changed nothing').toBeVisible();
    await page.getByTestId('upload-date-change').click();
    await typeDateBoxes(page, { day: '31', month: '2', year: '2019' });
    await page.getByTestId('upload-date-save').click();
    await expect(page.getByTestId('upload-date-error')).toHaveText(word('family.dob.notADate'));
    await expect(sheet).toBeVisible();
    await typeDateBoxes(page, { day: '15', month: '3', year: '2026' });
    await page.getByTestId('upload-date-save').click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('upload-date-change')).toBeFocused();
    await expect(page.getByTestId('upload-date-suggested')).toHaveCount(0);
    await save(page);
    await expect.poll(async () => (await rows())[0]?.date).toBe('2026-03-15');
  });

  test('STORY-011 AC-6 Calm with no date found (fx21): "Date of report: not found" and a "Choose date" button; Save is enabled; the type question is shown with Other chosen and suggested; choosing Bill is saved', async ({ page }) => {
    const w = await seedWorld({ calm: true });
    await reviewOf(page, fx21(), w.patientA);
    await expect(page.getByTestId('upload-date-line')).toHaveText(word('upload.date.notFound'));
    await expect(page.getByTestId('upload-date-choose')).toBeVisible();
    await hasNo(page, ['upload-date-suggested', 'upload-name-banner']);
    await expect(page.getByTestId('upload-type-question')).toContainText(word('upload.type.question'));
    for (const k of TYPE_KEYS) await expect(page.getByTestId(`upload-type-option-${k}`)).toHaveAttribute('aria-checked', k === 'other' ? 'true' : 'false');
    await expect(page.getByTestId('upload-type-suggested')).toHaveText(suggestedWord);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('upload-type-option-bill').click();
    await expect(page.getByTestId('upload-type-option-bill')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('upload-type-suggested')).toHaveCount(0);
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ type: 'bill', date: '' })]);
  });

  test('STORY-011 AC-6 Calm with the suggester failed: the type question shows with nothing chosen and Save is off with "Choose a type first" until one is chosen', async ({ page }) => {
    const w = await seedWorld({ calm: true }); await failTheSuggester(page);
    await reviewOf(page, fx01(), w.patientA);
    await expect(page.getByTestId('upload-type-question')).toBeVisible();
    for (const k of TYPE_KEYS) await expect(page.getByTestId(`upload-type-option-${k}`)).toHaveAttribute('aria-checked', 'false');
    await hasNo(page, ['upload-type-suggested', 'upload-date-suggested']);
    await expect(saveButton(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(reasonOf(page)).toHaveText(word('upload.type.reason'));
    await page.getByTestId('upload-type-option-lab_report').click();
    await expect(reasonOf(page)).toHaveCount(0);
    await expect(saveButton(page)).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('STORY-011 AC-7 Calm banner: the same words and answers as Standard, the buttons are at least 64 px high, and the type, date and Save follow in the order of the contract', async ({ page }) => {
    const w = await seedWorld({ calm: true });
    await reviewOf(page, fx01(), w.ravi);
    await expect(page.getByTestId('upload-name-banner')).toContainText(word('upload.nameMismatch', { named: 'Test Patient A', chosen: 'Ravi Fixture' }));
    for (const id of ['upload-name-keep', 'upload-name-change']) expect((await page.getByTestId(id).boundingBox())!.height, `${id} height`).toBeGreaterThanOrEqual(64);
    expect((await page.getByTestId('upload-person-change').boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect(await domOrder(page, ['upload-person-line', 'upload-person-change', 'upload-name-banner', 'upload-name-keep', 'upload-name-change', 'upload-type-question', 'upload-date-line', 'upload-date-change', 'upload-save-reason', 'upload-save', 'upload-cancel']))
      .toEqual(['upload-person-line', 'upload-person-change', 'upload-name-banner', 'upload-name-keep', 'upload-name-change', 'upload-date-line', 'upload-date-change', 'upload-save-reason', 'upload-save', 'upload-cancel']);
    // Tab walks the controls in that order
    await page.getByTestId('upload-person-change').focus();
    const seen = [await focusedId(page)];
    for (let i = 0; i < 8 && seen[seen.length - 1] !== 'upload-cancel'; i++) { await page.keyboard.press('Tab'); seen.push(await focusedId(page)); }
    expect(seen).toEqual(['upload-person-change', 'upload-name-keep', 'upload-name-change', 'upload-date-change', 'upload-save', 'upload-cancel']);
    await page.getByTestId('upload-name-keep').click();
    await expect(page.getByTestId('upload-name-kept')).toBeFocused();
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.ravi })]);
  });

  test('STORY-011 AC-6 Calm without a banner or a date: the type question comes before the date line, the date choice before Save, in DOM order', async ({ page }) => {
    const w = await seedWorld({ calm: true });
    await reviewOf(page, fx21(), w.patientA);
    expect(await domOrder(page, ['upload-person-line', 'upload-person-change', 'upload-type-question', 'upload-date-line', 'upload-date-choose', 'upload-save', 'upload-cancel']))
      .toEqual(['upload-person-line', 'upload-person-change', 'upload-type-question', 'upload-date-line', 'upload-date-choose', 'upload-save', 'upload-cancel']);
  });

  test('STORY-011 AC-6 Calm "Choose date" opens the same dialog; a date chosen there is saved', async ({ page }) => {
    const w = await seedWorld({ calm: true });
    await reviewOf(page, fx21(), w.patientA);
    await page.getByTestId('upload-date-choose').click();
    await typeDateBoxes(page, { day: '5', month: '3', year: '2019' });
    await page.getByTestId('upload-date-save').click();
    await expect(page.getByTestId('upload-date-sheet')).toHaveCount(0);
    await expect(page.getByTestId('upload-date-line')).toContainText('2019');
    await expect(page.getByTestId('upload-date-suggested'), 'a date the person chose is not "Suggested"').toHaveCount(0);
    await save(page);
    await expect.poll(async () => (await rows())[0]?.date).toBe('2019-03-05');
  });
});

test.describe('STORY-011 sizes, focus and accessibility on UP-7', () => {
  test('STORY-011 the Change, Change type and banner buttons are at least 48 px high (the banner buttons 56), and the DOM order of Standard is person, type, suggestions, banner, Save', async ({ page }) => {
    const w = await seedWorld();
    await reviewOf(page, fx01(), w.ravi);
    for (const id of ['upload-person-change', 'upload-type-change']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);
    for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(56);
    expect(await domOrder(page, ['upload-person-line', 'upload-person-change', 'upload-type-chip', 'upload-type-change', 'upload-suggest', 'upload-name-banner', 'upload-kept-pages', 'upload-save-reason', 'upload-save', 'upload-cancel']))
      .toEqual(['upload-person-line', 'upload-person-change', 'upload-type-chip', 'upload-type-change', 'upload-suggest', 'upload-name-banner', 'upload-kept-pages', 'upload-save-reason', 'upload-save', 'upload-cancel']);
  });

  for (const vp of [{ name: '360', width: 360, height: 740 }, { name: '768', width: 768, height: 1024 }, { name: '1280', width: 1280, height: 800 }]) {
    test(`STORY-011 axe finds nothing on UP-7 at ${vp.name} with the banner, and with a date error`, async ({ page }) => {
      const w = await seedWorld(); await page.setViewportSize({ width: vp.width, height: vp.height });
      await reviewOf(page, fx01(), w.ravi);
      await expect(page.getByTestId('upload-name-banner')).toBeVisible();
      const withBanner = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(withBanner.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), 'axe with the banner').toEqual([]);
      await typeDateBoxes(page, { day: '31', month: '2', year: '2019' }); await page.getByTestId('upload-date-year').blur();
      await expect(page.getByTestId('upload-date-error')).toBeVisible();
      const withError = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(withError.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), 'axe with the date error').toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow, 'no horizontal scroll').toBe(false);
    });
  }
});

test.describe('STORY-011 security 2.2 the name, age and sex printed on a report are not stored or sent', () => {
  test('STORY-011 security 2.2 a report printing the patient name CANARY-ZEBRA (no such person): the canary is in no request URL or body, console message, browser storage, address, history state or title, in the review step and after Save', async ({ page }) => {
    const w = await seedWorld();
    const canary = 'CANARY-ZEBRA';
    const file = tempFile('canary-report.pdf', textPdf([
      'Example Diagnostics Lab 12 Sample Road, Example City - 000000', `Patient Name: ${canary} Sample Date: 14-03-2026`, 'Age / Sex: 93 Y / Female Report Date: 14-03-2026', 'Referred By: Dr. Example Referrer Report ID: EX-CANARY-0001',
      'LIPID PROFILE', 'Test Result Unit Reference Range', 'Total Cholesterol 212 H mg/dL < 200', 'Example Diagnostics Lab | Page 1 of 1']));
    const wire: string[] = []; const consoleText: string[] = [];
    // every URL, and every body except two that carry the report on purpose: the file itself (the storage PUT) and the page text rows (S5-A6 saves the text of each kept page with the document)
    page.on('request', (r) => { const own = r.method() === 'PUT' || r.url().includes('/rest/v1/document_pages'); wire.push(`${r.method()} ${r.url()} ${own ? '' : (r.postData() ?? '')}`); });
    page.on('console', (m) => { consoleText.push(m.text()); });
    page.on('pageerror', (err) => { consoleText.push(err.message); });
    await signInAs(page, 'owner');
    expect(await startUpload(page, file, w.patientA)).toBe('review');
    await expect(page.getByTestId('upload-review-title')).toBeVisible();
    await hasNo(page, ['upload-name-banner']); // the printed name is nobody's: no person is suggested
    await expect(page.getByTestId('upload-person-line')).toHaveText(word('upload.personLine', { name: 'Test Patient A' }));
    await expect(page.getByTestId('upload-lab')).toHaveValue('Example Diagnostics Lab'); // the file was read, so the absence of the canary below is not an unread file
    const look = async (when: string) => {
      const inPage = await page.evaluate(() => ({ href: location.href, title: document.title, state: JSON.stringify(history.state ?? null) }));
      const kept = await browserStorage(page);
      for (const [where, text] of [['request', wire.join('\n')], ['console', consoleText.join('\n')], ['address', inPage.href], ['title', inPage.title], ['history', inPage.state], ['storage', kept]] as const) {
        expect(text.includes(canary) || /zebra/i.test(text), `${when}: the printed name is in the ${where}`).toBe(false);
      }
    };
    await look('review');
    await save(page);
    await expect.poll(rows).toEqual([expect.objectContaining({ profileId: w.patientA, lab: 'Example Diagnostics Lab' })]);
    await look('after Save');
    const body = (await db().rows(`select coalesce(string_agg(t.x, ' '), '') from (select row_to_json(d)::text x from public.documents d) t`))[0]![0]!;
    expect(/zebra/i.test(body), 'the stored row holds no part of the printed name').toBe(false);
    const log = (await db().rows(`select coalesce(string_agg(row_to_json(a)::text, ' '), '') from public.activity_log a`))[0]![0]!;
    expect(/zebra/i.test(log), 'the activity log holds no part of the printed name').toBe(false);
  });
});
