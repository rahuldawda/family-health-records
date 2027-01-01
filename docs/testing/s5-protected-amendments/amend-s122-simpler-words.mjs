#!/usr/bin/env node
// STORY-122 (the design manager's text sweep, after the owner said the pages repeat themselves): the PROTECTED tests whose words or ids changed on purpose. For the qa-lead to read, the team lead applies it.
// Every changed assertion is one pair below, under the row of the sweep that changed it. What is not listed here is unchanged. Two rules were kept: a line that went is asserted to be gone, and a fact that moved is asserted where it is now.
//
//   node docs/testing/s5-protected-amendments/amend-s122-simpler-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s122-simpler-words.mjs
//
// An edit is [old, new] or [old, new, times]: the old text must be there exactly once, or exactly `times` times. Nothing is written when one of them is not.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [];
const job = (file, ...edits) => jobs.push({ file, edits });

// ---------------------------------------------------------------------------------------------------------------------------- unit: the catalogue and core
// row 15: when every value waits, one sentence in place of two
job('packages/core/test/STORY-108.value-lines.test.ts',
  ["v({ toCheck: 3 }) })).toEqual([{ kind: 'read', count: 3 }, { kind: 'waiting', count: 3, trends: true }]);", "v({ toCheck: 3 }) })).toEqual([{ kind: 'allWaiting', count: 3 }]);"]);
// rows 26 (one photo hint for both apps) and 14 (the line became the title, so it has no full stop)
job('packages/i18n/test/STORY-001.upload-android-keys.test.ts',
  ['choosePhotosHintPhone: []', 'choosePhotosHint: []'],
  ["expect(get('choosePhotosHintPhone'))", "expect(get('choosePhotosHint'))"],
  ["design D the saved line is \"Saved to <name>\\'s reports.\"'", "design D the saved title is \"Saved to <name>\\'s reports\"'"],
  ['.toBe("Saved to Asha\'s reports.")', '.toBe("Saved to Asha\'s reports")']);
// rows 13 (the key is gone) and 12 (two new keys)
job('packages/i18n/test/STORY-006.upload-keys.test.ts',
  ['photosAsIs: [], ', "pagesKeptRemoved_one: ['count', 'removed'], pagesKeptRemoved_other: ['count', 'removed'], blankRemoved_one: ['count'], blankRemoved_other: ['count'], "]);
// row 7: without the key this line would still pass, because i18next answers with the key's own name
job('packages/i18n/test/STORY-093.catalogue-keys.test.ts',
  ['the smoke-screen keys exist: home.title is "Family Health Records" and home.tagline is not empty', 'the smoke-screen key exists: home.title is "Family Health Records"'],
  ["    expect(i.t('home.tagline').trim().length).toBeGreaterThan(5);\n", '']);

// ---------------------------------------------------------------------------------------------------------------------------- unit: web and Android, the same change in both
for (const app of ['web', 'mobile']) {
  const web = app === 'web';
  const dir = `apps/${app}/test`;
  // rows 12 and 13: no size line when the size did not change, and none for a photo
  job(`${dir}/STORY-006.not-optimised.test.tsx`,
    ['the check screen shows exactly one size line.', 'the check screen shows at most one size line.'],
    ["describe('STORY-006 AC5 exactly one size line on the check screen'", "describe('STORY-006 AC5 at most one size line on the check screen'"],
    ["for (const [kind, id] of [['same_size', ids[0]], ['made_smaller', ids[1]], ['not_optimised', ids[2]], ['photo', ids[3]]] as const) {", "for (const [kind, drawn] of [['same_size', []], ['made_smaller', ['upload-made-smaller']], ['not_optimised', ['upload-not-optimised']], ['photo', []]] as const) {"],
    ['kind).toEqual([id]);', 'kind).toEqual(drawn);'],
    web ? ["expect(draw('same_size', look)).toContain('File size: 390 KB. It stays about the same.');", "expect(draw('same_size', look)).not.toMatch(/File size|390 KB|stays about the same/);"]
      : ["expect(by(draw('same_size', look), 'upload-same-size')!.text).toBe('File size: 390 KB. It stays about the same.');", "expect(draw('same_size', look)).not.toMatch(/File size|390 KB|stays about the same/);"],
    ['both sizes read "%s": the same-size line, never "Made smaller: A to A"', 'both sizes read "%s": no size line, never "Made smaller: A to A"'],
    [".toEqual(['upload-same-size']);", '.toEqual([]);'],
    ['expect(html).toContain(`File size: ${shown}. It stays about the same.`);', 'expect(html).not.toContain(shown);']);
  // row 19: the skipped line. Row 18: the progress line; one report waits here, so the second count is not said
  job(`${dir}/STORY-014.value-review.test.tsx`,
    ["toContain('You skipped these. They are still waiting.');", "toContain('Still waiting');"],
    ['"Value 1 of 2 in this report. 2 left in all." and', '"Value 1 of 2." (one report waits: no second count) and'],
    [".toBe('Value 1 of 2 in this report. 2 left in all.');", ".toBe('Value 1 of 2.');"],
    // design review, change 1: the number is the title; no size line and no progress line (each report's row says how many are checked)
    ['the size line counts only the doubtful values ("5 values to check in 2 reports")', 'the title counts only the doubtful values ("6 values to check")'],
    ["expect(text(byId(html, 'review-size'))).toBe('6 values to check in 2 reports');", "expect(text(byId(html, 'review-title'))).toBe('6 values to check'); expect(byId(html, 'review-size')).toBeNull();"],
    ['the singular: "1 value to check in 1 report"', 'the singular: "1 value to check"'],
    ["expect(text(byId(list(state, store), 'review-size'))).toBe('1 value to check in 1 report');", "expect(text(byId(list(state, store), 'review-title'))).toBe('1 value to check');"],
    ["for (const html of [loading, err, off]) expect(byId(html, 'review-title')).not.toBeNull();", "for (const html of [loading, err, off]) expect(text(byId(html, 'review-title'))).toBe('Values to check');"],
    ['review-skipped only after a skip; review-progress only after something was checked', 'review-skipped only after a skip; never a line with the same numbers again'],
    ["expect(text(byId(html, 'review-progress'))).toBe('2 checked, 6 left');", "expect(byId(html, 'review-progress')).toBeNull(); expect(pageText(html)).not.toMatch(/\\d+ left/);"]);
  // row 8: the person is named once (report-person), the type and the date once (report-title), and "Added by" ends the header
  job(`${dir}/STORY-057.document-uploader.test.tsx`,
    [' for Asha on 15 Jun 2026', ' on 15 Jun 2026', 6],
    ["'report-person', 'report-added-by', 'report-type', 'report-date', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-pages', 'report-removed-pages', 'report-values-line'",
      web ? "'report-person', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-pages', 'report-removed-pages', 'report-added-by', 'report-values-line'"
        : "'report-person', 'report-lab', 'report-doctor', 'report-chip-not-optimised', 'report-chip-handwritten', 'report-added-by', 'report-pages', 'report-removed-pages', 'report-values-line'"]);
  // row 17
  job(`${dir}/STORY-062.admin-menu.test.tsx`,
    ['Carol Caregiver will become the Owner. You will become a Caregiver.', 'Carol Caregiver will control the whole family. You will become a Caregiver.']);
  // row 15
  const look = web ? '' : ', look';
  job(`${dir}/STORY-108.saved-screen.test.tsx`,
    [`await lines({ pending: (sent) => sent }${look})).toEqual([['read', SAYS.read2], ['waiting', SAYS.waiting2]]);`, `await lines({ pending: (sent) => sent }${look})).toEqual([['waiting', SAYS.allWait2]]);`],
    [`await lines({ pages: [twoRows(), pictureOnly(2)] }${look})).toEqual([['read', SAYS.read2], ['waiting', SAYS.waiting2], `, `await lines({ pages: [twoRows(), pictureOnly(2)] }${look})).toEqual([['waiting', SAYS.allWait2], `]);
}

// rows 12 and 13
job('apps/web/test/STORY-006.upload-screens.test.tsx',
  ['upload-made-smaller | upload-not-optimised | upload-photos-as-is (exactly one of the three), upload-removed-pages (only when pages were removed), upload-kept-pages,', 'upload-made-smaller | upload-not-optimised (at most one), upload-no-ocr (a photo), upload-kept-pages (with the blank pages removed, in one line),'],
  ['a photo: "Saved at its original size.", no removed line, no error', 'a photo: the app cannot read it yet; no size line, no removed line, no error'],
  ["expect(text(html, 'upload-photos-as-is')).toBe(cat.photosAsIs);", "expect(text(html, 'upload-no-ocr')).toBe(cat.noOcrYet); expect(tag(html, 'upload-photos-as-is')).toBeNull();"],
  ['the removed-pages sentence is the same everywhere and only when pages were removed', 'the removed pages are said in one line with the kept ones, and only when pages were removed'],
  ["it.each([[2, fmt(cat.removedPages_other!, { count: 2 })], [1, cat.removedPages_one!], [5, fmt(cat.removedPages_other!, { count: 5 })]])('STORY-007 %i removed: \"%s\" then the kept pages'", "it.each([[2, '3 pages kept, 2 blank pages removed.'], [1, '3 pages kept, 1 blank page removed.'], [5, '3 pages kept, 5 blank pages removed.']])('STORY-007 %i removed: \"%s\"'"],
  ["expect(text(html, 'upload-removed-pages')).toBe(line); expect(text(html, 'upload-kept-pages')).toBe(fmt(cat.readyPages_other!, { count: 3 })); expect(html.indexOf('upload-removed-pages')).toBeLessThan(html.indexOf('upload-kept-pages'));", "expect(text(html, 'upload-kept-pages')).toBe(line); expect(tag(html, 'upload-removed-pages')).toBeNull();"]);
// rows 26, 12, 13 and 14
job('apps/mobile/test/STORY-006.upload-screens.test.tsx',
  ['(hint upload.choosePhotosHintPhone)', '(hint upload.choosePhotosHint)'],
  ['the title upload.saved (header), upload-saved-to with upload.savedTo, upload-removed-pages', 'upload-saved, the title (header): upload.savedTo with the name, upload.saved without one; upload-removed-pages'],
  ['expect(p.text).toContain(cat.choosePhotosHintPhone);', 'expect(p.text).toContain(cat.choosePhotosHint);'],
  ['a photo: "Saved at its original size." with the no-reading line', 'a photo: only the no-reading line'],
  ["expect(by(p, 'upload-photos-as-is')!.text).toBe(cat.photosAsIs); expect(pageText(p)).toContain(cat.noOcrYet);", "expect(by(p, 'upload-photos-as-is')).toBeUndefined(); expect(pageText(p)).toContain(cat.noOcrYet);"],
  ["it.each([[2, 'other'], [1, 'one']])('STORY-007 AC7 %i pages removed: the sentence of the story, then the pages kept; nothing removed: no removed line', (n, form) => {", "it.each([[2, '3 pages kept, 2 blank pages removed.'], [1, '3 pages kept, 1 blank page removed.']])('STORY-007 AC7 %i pages removed: one line, \"%s\"; nothing removed: only the pages kept', (n, line) => {"],
  ["expect(by(html, 'upload-removed-pages')!.text).toBe(form === 'one' ? cat.removedPages_one : fmt(cat.removedPages_other!, { count: n })); expect(by(html, 'upload-kept-pages')!.text).toBe(fmt(cat.readyPages_other!, { count: 3 }));", "expect(by(html, 'upload-kept-pages')!.text).toBe(line); expect(by(html, 'upload-removed-pages')).toBeUndefined();"],
  ["expect(by(draw({}, { removedPages: 0 }), 'upload-removed-pages')).toBeUndefined();", "expect(by(draw({}, { removedPages: 0 }), 'upload-kept-pages')!.text).toBe(fmt(cat.readyPages_other!, { count: 3 }));"],
  ["UP-9 the title, \"Saved to Asha Synthetic\\'s reports.\", the removed line again", "UP-9 the title \"Saved to Asha Synthetic\\'s reports\", the removed line"],
  ["expect(by(h, 'upload-saved')!.text).toBe(cat.saved); expect(by(h, 'upload-saved-to')!.text).toBe(fmt(cat.savedTo!, { name: 'Asha Synthetic' }));", "expect(by(h, 'upload-saved')!.text).toBe(fmt(cat.savedTo!, { name: 'Asha Synthetic' })); expect(by(h, 'upload-saved-to')).toBeUndefined();"]);
// row 11: "Suggested" is said once and ties to the chip; the button shows "Change", and a screen reader hears "Change type"
job('apps/web/test/STORY-011.upload-suggestions.test.tsx',
  ['a chip with the word Suggested and its help', 'a chip with the word Suggested'],
  ['upload-type-suggested reads Suggested, upload-type-help is tied to the chip', 'upload-type-suggested reads Suggested and is tied to the chip'],
  ["    expect(text(h, 'upload-type-help')).toBe(word('upload.suggestedHelp'));\n", "    ABSENT(h, ['upload-type-help']);\n"],
  ["toBe(attr(tag(h, 'upload-type-help'), 'id'));", "toBe(attr(tag(h, 'upload-type-suggested'), 'id'));"],
  ["expect(text(h, 'upload-type-change')).toBe(word('upload.type.change'));", "expect(text(h, 'upload-type-change')).toBe(word('upload.personChange')); expect(attr(tag(h, 'upload-type-change'), 'aria-label')).toBe(word('upload.type.change'));"]);
job('apps/mobile/test/STORY-011.upload-suggestions.test.tsx',
  ['is a chip with the word Suggested and its help', 'is a chip with the word Suggested'],
  ['upload-type-suggested reads Suggested, upload-type-help reads the help line, and Change type is a button of 48 dp or more', 'upload-type-suggested reads Suggested, and Change is a button of 48 dp or more that TalkBack names "Change type"'],
  ["    expect(by(h, 'upload-type-help')!.text).toBe(word('upload.suggestedHelp'));\n", "    gone(h, ['upload-type-help']);\n"],
  ["expect(b.text).toBe(word('upload.type.change'));", "expect(b.text).toBe(word('upload.personChange')); expect(b.props.accessibilityLabel).toBe(word('upload.type.change'));"]);
// row 14
job('apps/web/test/STORY-108.saved-screen-values.test.tsx',
  ["expect(text(h, 'upload-saved-to')).toBe(\"Saved to Asha Synthetic's reports.\");", "expect(text(h, 'upload-saved')).toBe(\"Saved to Asha Synthetic's reports\");"],
  ["expect(h.indexOf('upload-saved-to'))", "expect(h.indexOf('data-testid=\"upload-saved\"'))"],
  // "Check it" for one value, "Check them" for more: one value waits in these three
  ['the person may check them (%o): an outlined "Check them" before "Done"', 'the person may check it (%o): an outlined "Check it" before "Done"'],
  ["expect(text(h, 'upload-check-values')).toBe('Check them');", "expect(text(h, 'upload-check-values')).toBe('Check it');"]);
job('apps/mobile/test/STORY-108.value-lines.test.tsx',
  ["by(h, 'upload-saved-to')!.at", "by(h, 'upload-saved')!.at"],
  ['the person may check them: an outlined "Check them" before "Done"', 'the person may check it: an outlined "Check it" before "Done"'],
  ["expect(button.text).toBe('Check them');", "expect(button.text).toBe('Check it');"]);

// ---------------------------------------------------------------------------------------------------------------------------- browser
// rows 12 and 13
job('e2e/web/STORY-006-optimise.spec.ts',
  ['with the second number smaller, or "stays about the same"; never "Not optimised"', 'with the second number smaller, or no sizes line when it stays about the same; never "Not optimised"'],
  ["const smaller = page.getByTestId('upload-made-smaller'); const same = page.getByTestId('upload-same-size'); await expect(smaller.or(same)).toBeVisible();", "const smaller = page.getByTestId('upload-made-smaller'); await expect(page.getByTestId('upload-kept-pages')).toBeVisible(); // the two lines are drawn together"],
  ["} else { await expect(same).toContainText('stays about the same'); await expect(page.getByTestId('upload-made-smaller')).toHaveCount(0); }", "} else { await expect(page.getByTestId('upload-same-size')).toHaveCount(0); await expect(page.getByText(/File size|stays about the same/)).toHaveCount(0); }"],
  // qa-lead: the sizes line is tied to what was really stored (the app's rule: smaller by more than a tenth), so its absence can't pass by itself
  ["await watchUpload(page); await signInAs(page, 'owner'); expect(await startUpload(page, FX('fx21-", "const w = await watchUpload(page); await signInAs(page, 'owner'); expect(await startUpload(page, FX('fx21-"],
  ["    await expect(page.getByTestId('upload-refused')).toHaveCount(0);\n  });\n  test('STORY-007 AC7 ", "    await expect(page.getByTestId('upload-refused')).toHaveCount(0);\n    const said = await smaller.isVisible(); await page.getByTestId('upload-save').click(); await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 });\n    const picked = readFileSync(FX('fx21-scanned-pdf-no-text-layer/report.pdf')).length; const stored = w.sent.find((s) => s.kind === 'put')!.body!.length;\n    expect(said, 'the line is there exactly when the stored file is more than a tenth smaller').toBe((picked - stored) * 10 > picked);\n  });\n  test('STORY-007 AC7 "],
  ['the note "2 pages removed (blank pages)" and the kept pages are on the check screen and again after saving', '"3 pages kept, 2 blank pages removed." is on the check screen, and the removed pages are said again after saving'],
  ["const removed = page.getByTestId('upload-removed-pages'); await expect(removed).toContainText('2 pages removed (blank pages).'); await expect(page.getByTestId('upload-kept-pages')).toContainText('3 pages kept.');", "await expect(page.getByTestId('upload-kept-pages')).toHaveText('3 pages kept, 2 blank pages removed.');"],
  ["await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await expect(page.getByTestId('upload-removed-pages')).toBeVisible();", "await expect(page.getByTestId('upload-saved')).toBeVisible({ timeout: 40_000 }); await expect(page.getByTestId('upload-removed-pages')).toHaveText('2 pages removed (blank pages).');"],
  ['a small file the engines handle without failing shows its sizes line: no label,', 'a small file the engines handle without failing: no label,'],
  ["await expect(page.getByTestId('upload-made-smaller').or(page.getByTestId('upload-same-size'))).toBeVisible();", "await expect(page.getByTestId('upload-kept-pages')).toBeVisible();"],
  ["await expect(page.getByTestId('upload-photos-as-is')).toBeVisible();", "await expect(page.getByTestId('upload-no-ocr')).toBeVisible();"]);
// row 11
job('e2e/web/STORY-008-document-type.spec.ts',
  ['the type is Lab report with Suggested and its help line; Change type opens the nine', 'the type is Lab report with Suggested; "Change" opens the nine'],
  ["    await expect(page.getByTestId('upload-type-help')).toHaveText(word('upload.suggestedHelp'));\n", "    await expect(page.getByTestId('upload-type-help')).toHaveCount(0);\n"],
  ['// the chip is tied to its help so a screen reader says "Lab report, Suggested. You can change it."', '// the chip is tied to that word, so a screen reader says "Lab report, Suggested"; the button shows "Change" and is named "Change type"'],
  ["toHaveAccessibleDescription(word('upload.suggestedHelp'));\n", "toHaveAccessibleDescription(suggestedWord);\n    await expect(page.getByTestId('upload-type-change')).toHaveText(word('upload.personChange'));\n    await expect(page.getByTestId('upload-type-change')).toHaveAccessibleName(word('upload.type.change'));\n"]);
// rows 16 (the count is the heading) and 18
job('e2e/web/STORY-013-routing.spec.ts',
  ["await expect(T(page, 'review-card-title')).toHaveText('Values to check');", "await expect(T(page, 'review-card').getByRole('heading')).toHaveText('2 values to check'); // the count is the heading"],
  [".toHaveText('Value 1 of 2 in this report. 2 left in all.');", ".toHaveText('Value 1 of 2.');"],
  ["await expect(T(page, 'review-size')).toHaveText(sizeWords(routed.waiting, 1));", "await expect(T(page, 'review-title')).toHaveText(sizeWords(routed.waiting));"]);
// design review, change 1: the title is the number
job('e2e/web/support/review.ts',
  ['/** "25 values to check in 2 reports" (contract section 2, `review.size`). */', '/** "25 values to check", the title (contract section 2, `review.card.count`). */'],
  ["export const sizeWords = (values: number, reports: number) => `${values} ${plural(values, 'value', 'values')} to check in ${reports} ${plural(reports, 'report', 'reports')}`;", "export const sizeWords = (values: number) => `${values} ${plural(values, 'value', 'values')} to check`;"]);
// rows 18 (more than one report waits here, so the second count is said) and 19
job('e2e/web/STORY-014-value-review.spec.ts',
  ['of ${a.total} in this report. ${pendingOf().length} left in all.`', 'of ${a.total}. ${pendingOf().length} left in all.`'],
  ["toContainText('You skipped these. They are still waiting.');", "toContainText('Still waiting');"],
  ["of ${report('B').total} in this report.`", "of ${report('B').total}.`"],
  ["await expect(T(page, 'review-size')).toHaveText(sizeWords(waiting, reports.length));", "await expect(T(page, 'review-title')).toHaveText(sizeWords(waiting)); await expect(T(page, 'review-size')).toHaveCount(0);"],
  ['// the seed has one value a person already confirmed (report A): VR-1 says how many are checked and offers "Carry on checking"', '// the seed has one value a person already confirmed (report A): its row says so (above), nothing repeats it, and VR-1 offers "Carry on checking"'],
  ["await expect(T(page, 'review-progress')).toHaveText(`${checkedAlready} checked, ${waiting} left`);", "await expect(T(page, 'review-progress')).toHaveCount(0);"],
  ['the sentences: the size line and the report rows', 'the sentences: the title and the report rows'],
  ["await expect(T(page, 'review-progress')).toHaveText(`${a.checked + 1} checked, ${pendingOf().length - 1} left`);", "await expect(T(page, `review-report-${docOf(w, 'A')}`)).toContainText(`${a.checked + 1} of ${a.total} checked`);"],
  ["await expect(T(page, 'review-size')).toHaveText(sizeWords(pendingOf().length - 1, expectedReports().length));", "await expect(T(page, 'review-title')).toHaveText(sizeWords(pendingOf().length - 1));"],
  ["await expect(T(page, 'review-size')).toHaveText(sizeWords(pendingOf().length, expectedReports().length));", "await expect(T(page, 'review-title')).toHaveText(sizeWords(pendingOf().length));"]);
// row 8
job('e2e/web/STORY-057-report-screen.spec.ts',
  ['"Added by <name> for <person> on <date>", the header', '"Added by <name> on <date>", the header'],
  ['"Added by Olive Owner for <person> on 15 Jun 2026": adder, person and the day it was added', '"Added by you on 15 Jun 2026": the adder and the day it was added'],
  ['`Added by you for ${member.name} on ${', '`Added by you on ${'],
  ["await expect(page.getByTestId('report-date')).toHaveText('Date of report: 14 Jun 2026');", "await expect(page.getByTestId('report-date')).toHaveCount(0); // the title says the type and the date\n    await expect(page.getByTestId('report-type')).toHaveCount(0);"],
  ["['report-title', 'report-person', 'report-added-by', 'report-type', 'report-date', 'report-lab', 'report-doctor', 'report-pages']", "['report-title', 'report-person', 'report-type', 'report-date', 'report-lab', 'report-doctor', 'report-added-by', 'report-pages']"], // the pages have their own section in the app, after the facts
  ['expect(order.filter((o) => want.includes(o))).toEqual(want);', "expect(order.filter((o) => want.includes(o))).toEqual(want.filter((o) => o !== 'report-type' && o !== 'report-date'));"],
  ['another member added it: "Added by <name> for <person> on <date>"', 'another member added it: "Added by <name> on <date>"'],
  ['`Added by ${sita.name} for ${fam.owner.name} on ${', '`Added by ${sita.name} on ${'],
  ['"Added by a former member for <person> on <date>"', '"Added by a former member on <date>"'],
  ['`Added by a former member for ${fam.owner.name} on ${', '`Added by a former member on ${']);
// "Check it" for one value: one value waits for the owner here
job('e2e/web/STORY-028-health-summary.spec.ts',
  ["toHaveText('1 value to check');\n  await expect(T(page, 'review-card-check')).toHaveText('Check them');", "toHaveText('1 value to check');\n  await expect(T(page, 'review-card-check')).toHaveText('Check it');"]);
// row 17
job('e2e/web/STORY-062-transfer-ownership.spec.ts',
  ['toContainText(`${WHO.caregiver.name} will become the Owner. You will become a Caregiver.`); // the app adds "This gives <Name> control of the whole family." in the same element', 'toHaveText(`${WHO.caregiver.name} will control the whole family. You will become a Caregiver.`);']);
// row 21
job('e2e/web/STORY-068-leave-group.spec.ts',
  ['`leave-owner-note` "Make someone else the owner first" and', '`leave-owner-note` "You are the owner. Make someone else the owner first." and'],
  ["toHaveText('Make someone else the owner first');", "toHaveText('You are the owner. Make someone else the owner first.');"]);
// row 7
job('e2e/web/STORY-085-google-signin.spec.ts',
  ["toHaveText('Family Health Records');", "toHaveText('Home');"]);
job('e2e/web/STORY-093-home-smoke.spec.ts',
  ['shows the app name as the page heading', 'the page heading is "Home" and the tab names the page and the app'],
  ["await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family Health Records');", "await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home');"],
  ["await expect(page.getByTestId('home-title')).toHaveText('Family Health Records');", "await expect(page.getByTestId('home-title')).toHaveText('Home');"],
  ['await expect(page).toHaveTitle(/Family Health Records/);', "await expect(page).toHaveTitle('Home - Family Health Records');"],
  ['has a main landmark with a tagline and no console errors', 'has a main landmark with no tagline and no console errors'],
  ["expect(text).toContain('Family Health Records');", "expect(text).toContain('Home');"],
  ["await expect(main.getByText(\"Keep your family's medical documents safe and in one place.\", { exact: true }), 'the tagline is on Home').toBeVisible();", "expect(text, 'no tagline').not.toContain('medical documents safe');"],
  ["expect(title).not.toBe('Family Health Records');", "expect(title).not.toBe('Home');"],
  ["Math.ceil('Family Health Records'.length * 1.25)", "Math.ceil('Home'.length * 1.25)"],
  [`  test('STORY-093 en-XA renders the tagline pseudo-localised', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-title')).toBeVisible();
    const tagline = (await page.locator('.home-tagline').innerText()).trim();
    expect(tagline).not.toBe("Keep your family's medical documents safe and in one place.");
    expect(tagline).toMatch(/[\\u00C0-\\u024F]/);
    expect(tagline).not.toContain('{{');
  });

`, '']);
// row 6
job('e2e/web/STORY-087-owner-export.spec.ts',
  ["await expect(page.getByTestId('export-partial')).toContainText('1 report could not be added');", "await expect(page.getByTestId('export-done')).toContainText('Saved, but 1 report is missing');"]);
// rows 15 and 14
job('e2e/web/STORY-108-server-off.spec.ts',
  ["toContainText(word('upload.values.waiting_other', { count: rows.length }));", "toHaveText(word('upload.values.allWait_other', { count: rows.length }));"],
  // a wait, no changed assertion: opening an address before the choice of person was saved cancels the save, and the next page shows the earlier person
  ["import { openSheet } from './support/person.ts';", "import { openSheet, pickPerson } from './support/person.ts';"],
  ["await openSheet(page); await page.getByTestId(`whose-row-${w.patientA}`).click(); await expect(page.getByTestId('whose-sheet')).toBeHidden();", "await openSheet(page); await pickPerson(page, w.patientA, (await db().rows(`select full_name from public.profiles where id = '${w.patientA}'`))[0]![0]!);"]);
job('e2e/web/STORY-108-values-to-database.spec.ts',
  ["await expect(page.getByTestId('upload-saved-to')).toHaveText(", "await expect(page.getByTestId('upload-saved')).toHaveText("],
  ["  await expect(page.getByTestId('upload-values-read')).toHaveText(word('upload.values.read_other', { count: e.values.length }));", "  if (DEVICE_AUTO) await expect(page.getByTestId('upload-values-read')).toHaveText(word('upload.values.read_other', { count: e.values.length }));\n  else { await expect(page.getByTestId('upload-values-waiting')).toHaveText(word('upload.values.allWait_other', { count: e.values.length })); await expect(page.getByTestId('upload-values-read')).toHaveCount(0); }"],
  ["toContainText(word('upload.values.waiting_other', { count: e.values.length }));", "toHaveText(word('upload.values.allWait_other', { count: e.values.length }));\n  await expect(page.getByTestId('upload-values-read')).toHaveCount(0);"]);

// ---------------------------------------------------------------------------------------------------------------------------- Android flows (Maestro)
// row 13
job('e2e/mobile/STORY-001-upload-photos.yaml', ['id: upload-photos-as-is', 'id: upload-no-ocr', 2]);
// row 12
job('e2e/mobile/STORY-006-optimise.yaml',
  ['says either how much smaller it is, or that it stays about the same; nothing failed', 'says how much smaller it is, or only how many pages are kept when it stays about the same; nothing failed'],
  ['      - assertVisible:\n          id: upload-same-size\n', '      - assertNotVisible: ".*(File size|stays about the same).*"\n']);
job('e2e/mobile/STORY-007-page-removal.yaml',
  ['shows "2 pages removed (blank pages)." before saving, then the pages kept.', 'shows "3 pages kept, 2 blank pages removed." before saving, and the removed pages again after it.'],
  ['- assertVisible:\n    id: upload-removed-pages\n    text: "${REMOVED} pages removed \\\\(blank pages\\\\)\\\\."\n', ''],
  ['text: "${KEPT} pages kept\\\\."', 'text: "${KEPT} pages kept, ${REMOVED} blank pages removed\\\\."']);
// row 11
job('e2e/mobile/STORY-008-document-type.yaml',
  ['with the word Suggested and its help line; "Change type" opens the', 'with the word Suggested; "Change" opens the'],
  ['BILL_WORD, SUGGESTED, HELP.', 'BILL_WORD, SUGGESTED.'],
  ['- assertVisible:\n    id: upload-type-help\n    text: ${HELP}\n', '- assertNotVisible:\n    id: upload-type-help\n']);
job('e2e/mobile/STORY-011-suggestions.sh', ['SUGGESTED HELP LAB_WORD', 'SUGGESTED LAB_WORD']);
// row 16
const cardTitle = '- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: review-card-title\n- assertVisible:\n    id: review-card-title\n    text: "Values to check"\n';
// design review, change 1: the number is the title, so nothing waits for or reads the two lines that are gone ("Start checking" is pinned: it says that the list is drawn)
job('e2e/mobile/STORY-013-routing.yaml', [cardTitle, ''],
  ['- extendedWaitUntil:\n    visible:\n      id: review-size\n    timeout: 30000\n- assertVisible:\n    id: review-size\n    text: "${WAITING_COUNT} values to check in 1 report"',
    '- extendedWaitUntil:\n    visible:\n      id: review-start\n    timeout: 30000\n- assertVisible:\n    id: review-title\n    text: "${WAITING_COUNT} values to check"']);
job('e2e/mobile/STORY-014-value-review.yaml', [cardTitle, ''],
  ['PENDING_LEFT_AFTER_ONE, SIZE_LINE, A_CHECKED_LINE, PROGRESS_LINE, PROGRESS_LINE_AFTER_ONE, START_WORDS', 'PENDING_LEFT_AFTER_ONE, A_CHECKED_LINE, START_WORDS'],
  ['- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-size\n- assertVisible:\n    id: review-size\n    text: "${SIZE_LINE}"\n', '- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-title\n- assertVisible:\n    id: review-title\n    text: "${PENDING_COUNT} values to check"\n'],
  ['so VR-1 already says how many are checked and offers "Carry on checking"', 'which its row says, so VR-1 offers "Carry on checking"'],
  ['- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-progress\n- assertVisible:\n    id: review-progress\n    text: "${PROGRESS_LINE}"\n', '- assertNotVisible:\n    id: review-size\n- assertNotVisible:\n    id: review-progress\n'],
  ['- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-progress\n- extendedWaitUntil:\n    visible:\n      id: review-progress\n    timeout: 15000\n- assertVisible:\n    id: review-progress\n    text: "${PROGRESS_LINE_AFTER_ONE}"\n', '- extendedWaitUntil:\n    visible:\n      id: review-start\n    timeout: 15000\n- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-title\n- assertVisible:\n    id: review-title\n    text: "${PENDING_LEFT_AFTER_ONE} values to check"\n']);
job('e2e/mobile/STORY-014-value-review-calm.yaml', ['- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-size\n- assertVisible:\n    id: review-size\n    text: "${SIZE_LINE}"\n', '- runFlow:\n    file: subflows/find-on-screen.yaml\n    env:\n      ID: review-title\n- assertVisible:\n    id: review-title\n    text: "${PENDING_COUNT} values to check"\n', 2]);
job('e2e/mobile/STORY-117-auto-accept.yaml', ['      id: review-size\n', '      id: review-title\n'], ['    id: review-size\n    text: "1 value to check in 1 report"', '    id: review-title\n    text: "1 value to check"']);
// the seed and the runner no longer carry the words of those two lines
job('e2e/support/seed-review.ts',
  ['"<n> values to check in <r> reports" and each report\'s "<checked> of <total> checked"', 'each report\'s "<checked> of <total> checked" (the title is PENDING_COUNT)'],
  ["  console.log(`SIZE_LINE=${pendingOf(w.rows).length} values to check in ${reports.length} reports`);\n", ''],
  ["  console.log(`PROGRESS_LINE=${checked} checked, ${pendingOf(w.rows).length} left`);\n  console.log(`PROGRESS_LINE_AFTER_ONE=${checked + 1} checked, ${pendingOf(w.rows).length - 1} left`);\n", '']);
job('scripts/ci/run-maestro.sh',
  ['PENDING_LEFT_AFTER_ONE SIZE_LINE A_CHECKED_LINE PROGRESS_LINE PROGRESS_LINE_AFTER_ONE START_WORDS', 'PENDING_LEFT_AFTER_ONE A_CHECKED_LINE START_WORDS'],
  ['PENDING_LEFT_AFTER_ONE | SIZE_LINE | *_CHECKED_LINE | PROGRESS_LINE | PROGRESS_LINE_AFTER_ONE | START_WORDS', 'PENDING_LEFT_AFTER_ONE | *_CHECKED_LINE | START_WORDS'],
  ['-e "SIZE_LINE=${SIZE_LINE}" -e "A_CHECKED_LINE=${A_CHECKED_LINE}" -e "PROGRESS_LINE=${PROGRESS_LINE}" -e "PROGRESS_LINE_AFTER_ONE=${PROGRESS_LINE_AFTER_ONE}" \\\n    -e "START_WORDS', '-e "A_CHECKED_LINE=${A_CHECKED_LINE}" -e "START_WORDS'],
  [' -e "SIZE_LINE=${SIZE_LINE}" || failed="${failed} STORY-014-calm"', ' || failed="${failed} STORY-014-calm"']);
// row 8: "Added by" is now below the facts of the report, so it is scrolled to, and the title is read before it
job('e2e/mobile/STORY-025-timeline.yaml',
  ['- assertVisible:\n    id: report-added-by\n', '- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: report-added-by\n- assertVisible:\n    id: report-added-by\n']);
job('e2e/mobile/STORY-057-report-screen.yaml',
  ['shows "Added by <name> for <person> on <date>"', 'shows "Added by <name> on <date>"'],
  ['reads "Added by <sister\'s name> for <sister\'s name> on 8 Jan 2026"', 'reads "Added by <sister\'s name> on 8 Jan 2026"'],
  ['- assertVisible:\n    id: report-added-by\n    text: "Added by you for .* on 15 Jun 2026"\n- scrollUntilVisible:\n    element:\n      text: "Lab report, 14 Jun 2026"\n    direction: DOWN\n    timeout: 20000\n- assertVisible: "Lab report, 14 Jun 2026"\n',
    '- assertVisible: "Lab report, 14 Jun 2026"\n- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: report-added-by\n- assertVisible:\n    id: report-added-by\n    text: "Added by you on 15 Jun 2026"\n'],
  ['- extendedWaitUntil:\n    visible:\n      id: report-added-by\n    timeout: 20000\n- assertVisible:\n    id: report-added-by\n    text: "Added by .* for .* on 8 Jan 2026"\n',
    '- extendedWaitUntil:\n    visible:\n      id: report-title\n    timeout: 20000\n- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: report-added-by\n- assertVisible:\n    id: report-added-by\n    text: "Added by (?!.* for ).* on 8 Jan 2026"\n']);
// row 17
job('e2e/mobile/STORY-062-transfer-ownership.yaml',
  ['text: ".*Sita Sister will become the Owner.*You will become a Caregiver.*"', 'text: "Sita Sister will control the whole family\\\\. You will become a Caregiver\\\\."']);
// row 7
for (const f of ['STORY-067-accept-invite', 'STORY-085-google-signin', 'STORY-095-api36-smoke']) job(`e2e/mobile/${f}.yaml`, ['text: "Family Health Records"', 'text: "Home"']);
// row 15: when every value waits, "upload-values-read" is not there; the one sentence has the number
const read = '- scrollUntilVisible:\n    element:\n      id: upload-values-read\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: upload-values-read\n    text: "The app read 6 values from this report\\\\."\n';
const branch = "- runFlow:\n    when:\n      true: ${AUTO == 'auto_accepted'}\n    commands:\n";
job('e2e/mobile/STORY-108-save-values.yaml',
  [read + branch, branch + read.replace(/^(?=.)/gm, '      ')],
  ['text: "6 values are waiting to be checked\\\\..*"\n', 'text: "The app read 6 values\\\\. Check them to see them in Trends\\\\."\n      - assertNotVisible:\n          id: upload-values-read\n'],
  // AC6: with automatic acceptance on, one value waits ("Check it"); with it off, all six do
  ['- assertVisible:\n    id: upload-check-values\n    text: "Check them"\n',
    "- runFlow:\n    when:\n      true: ${AUTO == 'auto_accepted'}\n    commands:\n      - assertVisible:\n          id: upload-check-values\n          text: \"Check it\"\n"
    + "- runFlow:\n    when:\n      true: ${AUTO != 'auto_accepted'}\n    commands:\n      - assertVisible:\n          id: upload-check-values\n          text: \"Check them\"\n"]);
// AC6: the word follows the number that waits, so a later change of the reading rules does not break it
job('e2e/web/STORY-108-save-values.spec.ts',
  ["  expect((await stored()).filter((r) => r.status === 'pending' && r.profileId === member.profileId).length).toBeGreaterThan(0);\n  await expect(T(page, 'upload-done')).toBeVisible();\n  await expect(T(page, 'upload-check-values')).toHaveText('Check them');\n",
    "  const waiting = (await stored()).filter((r) => r.status === 'pending' && r.profileId === member.profileId).length; expect(waiting).toBeGreaterThan(0);\n  await expect(T(page, 'upload-done')).toBeVisible();\n  await expect(T(page, 'upload-check-values')).toHaveText(waiting === 1 ? 'Check it' : 'Check them');\n"]);

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, , times = 1] of j.edits) { const n = text.split(old).length - 1; if (n !== times) problems.push(`${j.file}: expected the old text ${times === 1 ? 'once' : `${times} times`}, found ${n}: ${old.slice(0, 90)}`); }
  return text;
});
if (new Set(jobs.map((j) => j.file)).size !== jobs.length) problems.push('a file is listed twice: its edits must stand in one job');
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: ${jobs.length} files, ${jobs.reduce((n, j) => n + j.edits.length, 0)} edits, every old text is found as often as expected\n`); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
