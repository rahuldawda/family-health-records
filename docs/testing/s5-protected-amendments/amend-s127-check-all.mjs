#!/usr/bin/env node
// Amendment (frontend-mobile-engineer, 1 Jan 2027; STORY-127, the design approved by the owner that day), for the qa-lead to read and the team lead to apply. The unreadable row (VR-4) has the new form:
// name, value, unit and range filled in from the paper. Every changed assertion:
//   STORY-014.dev-signed-change (web)
//     1. the sign control is asked for on "Change this value" only. The new form has one field, which holds the result as printed ("<50"); that is asserted instead.
//   STORY-014.value-review (web), "AC-8 VR-4 Unreadable row"
//     2. the title is "We could not read this row", and the separate line under it is gone (it said the same).
//     3. a row with nothing read opens on "Keep the name on the paper" with the name, value and unit empty and the range as read: no test search, and the unit is a text field. All four are asserted.
//     4. the combobox and the unit list are asserted on a row whose test was read and whose number was not: the same ARIA, and the units follow the test.
//     5. the value has no decimal keyboard any more: it takes "<150" as printed. That is asserted.
//     6. a range field exists here now. The low and high fields still do not. A viewer gets none of the four new fields (AC-7).
//   The browser tests: "Start checking" and "Check them" (one report) open the report's page; "Check one at a time" there opens the screens these tests are about, and Back goes through the page again.
//   review helper (e2e/web/support/review.ts)
//     7. start, answerAll and listReady take that way. No assertion changes.
//   STORY-013-routing (web)
//     8. "Check them" with one report opens that report's page with its 2 rows. What the list says is asserted after opening the list.
//   STORY-014-review-opens-at-top, STORY-120-home-check-card (web)
//     9. only the way to the value and back. No assertion changes.
//   STORY-014-value-review (web)
//     10. the skip is made on a value opened from the list's address: the count of skipped values is for one stay on the list.
//     11. VR-4: title and line as in 2; the test is chosen after "Choose a test from the list".
//     12. SEC-A11-04: a read of values filters by person, or (the report's page) by report. Still ids and status only; the new column `printed_name` is watched too. The title says "of one readable value": a row that needs typing, and the page of the report, are saved by rpc/answer_readings.
//   STORY-014-signed-result-change, STORY-014-notices-order (web)
//     13. the unreadable row: the value field holds the sign as printed ("<40"), so there is no sign control; the test is chosen after "Choose a test from the list". What is stored is asserted as before.
//         Its save is rpc/answer_readings now, so the test that refuses saves refuses that too. No unit is taken for the person when the paper prints none (before: the first of the list), so the test chooses it.
//   STORY-057-report-screen (web), AC-6
//     14. one control more in the list: "Add a missing value", under the values and before "Open report".
//   STORY-108-save-values (web), AC-14, two tests
//     15. "Check them" on Saved opens the page of the report that was just saved (the only one that waits). The person's name and the way to answer are asserted there.
// Order, where the others are applied too: amend-s122-simpler-words, amend-121-sidebar, amend-less-text, then this one. It also fits without them.
//   node docs/testing/s5-protected-amendments/amend-s127-check-all.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s127-check-all.mjs --copy      (writes the amended texts, and the other tests that use the changed helper, as new files beside the tests, to run them before anything is applied; delete them afterwards)
//   node docs/testing/s5-protected-amendments/amend-s127-check-all.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const copy = process.argv.includes('--copy');
const signed = 'apps/web/test/STORY-014.dev-signed-change.test.tsx';
const review = 'apps/web/test/STORY-014.value-review.test.tsx';
const e2e = 'e2e/web/';
const helper = `${e2e}support/review.ts`;
const routing = `${e2e}STORY-013-routing.spec.ts`;
const top = `${e2e}STORY-014-review-opens-at-top.spec.ts`;
const card = `${e2e}STORY-120-home-check-card.spec.ts`;
const values = `${e2e}STORY-014-value-review.spec.ts`;
const signedRow = `${e2e}STORY-014-signed-result-change.spec.ts`;
const notices = `${e2e}STORY-014-notices-order.dev.spec.ts`;
const report = `${e2e}STORY-057-report-screen.spec.ts`;
const upload = `${e2e}STORY-108-save-values.spec.ts`;
const edits = [
  [signed, 'web: "Change this value" and the unreadable row have the sign control.', 'web: "Change this value" has the sign control; the form of an unreadable row holds the result as printed (STORY-127).'],
  [signed, "it.each([['review-change', change], ['unreadable', unreadable]] as const)(", "it.each([['review-change', change]] as const)("],
  [signed, '[^>]*selected=""`));\n  });\n});\n', `[^>]*selected=""\`));
  });
  it('STORY-014 STORY-127 the form of a row that needs typing holds the result as printed, sign and all', () => {
    const out = unreadable(value());
    expect(out).toMatch(/data-testid="unreadable-value"[^>]*value="<50"/);
    expect(out).not.toContain('unreadable-sign');
  });
});
`],
  [review, 'the title, the line, a combobox for the test, a numeric value, a unit list that follows the chosen test (empty until one is chosen), Save value, Skip and a More menu; no range fields',
    'the title; the name, value and unit to type where nothing was read, and the range as read; with the test read a combobox that holds it and its unit list; Save value, Skip and a More menu; no low and high fields'],
  [review, "toBe('Unreadable row'); expect(text(byId(html, 'unreadable-line'))).toBe('@LINE@');", "toBe('We could not read this row'); expect(byId(html, 'unreadable-line')).toBeNull();"],
  [review, "    const test = byId(html, 'unreadable-test')!;\n", `    expect(byId(html, 'unreadable-test')).toBeNull(); expect('checked' in byId(html, 'unreadable-keep')!.attrs).toBe(true);
    for (const id of ['unreadable-name', 'unreadable-value', 'unreadable-unit', 'unreadable-range']) { const f = byId(html, id)!; expect(f.tag, id).toBe('input'); expect(f.attrs.value, id).toBe(id === 'unreadable-range' ? '150 - 199' : ''); expect(f.attrs.autocomplete, id).toBe('off'); }
    expect(byId(html, 'unreadable-value')!.attrs.inputmode).not.toBe('decimal');
    const known = val('d1', { markerCode: 'HGB', valueOriginal: null, unitOriginal: 'g/dL' });
    const listed = unreadable(store.state(), store, known);
    const test = byId(listed, 'unreadable-test')!;
    expect(test.attrs.value).toBe('Hemoglobin');
`],
  [review, "    expect(byId(html, 'unreadable-value')!.attrs.inputmode).toBe('decimal'); expect(byId(html, 'unreadable-value')!.attrs.autocomplete).toBe('off');\n    expect(all(byId(html, 'unreadable-unit')!, (e) => e.tag === 'option')).toHaveLength(0);\n",
    "    expect(byId(listed, 'unreadable-unit')!.tag).toBe('select'); expect(all(byId(listed, 'unreadable-unit')!, (e) => e.tag === 'option').map(text)).toContain('g/dL');\n"],
  [review, "'review-crop', 'unreadable-line', 'unreadable-test', 'unreadable-value', 'unreadable-unit', 'unreadable-save']", "'review-crop', 'unreadable-keep', 'unreadable-name', 'unreadable-choose', 'unreadable-value', 'unreadable-unit', 'unreadable-range', 'unreadable-save']"],
  [review, "for (const id of ['unreadable-test', 'unreadable-value',", "for (const id of ['unreadable-keep', 'unreadable-name', 'unreadable-choose', 'unreadable-range', 'unreadable-test', 'unreadable-value',"],
  // ---- the browser tests
  [helper, "  await expect(T(page, 'review-title')).toBeVisible();\n", `  // STORY-127: Back from a value that was opened from a report's page goes to that page first
  await expect(T(page, 'review-title').or(T(page, 'check-back'))).toBeVisible();
  if (await T(page, 'check-back').count()) await T(page, 'check-back').click();
  await expect(T(page, 'review-title')).toBeVisible();
`],
  [helper, '/** From VR-1 to the first waiting value: Start checking. */', '/** From VR-1 to the first waiting value: Start checking, then "Check one at a time" on the report\'s page (STORY-127). */'],
  [helper, "await T(page, 'review-start').click(); await checkReady(page); }", "await T(page, 'review-start').click(); await T(page, 'check-one-by-one').click(); await checkReady(page); }"],
  [helper, "if (await list.count()) { await T(page, 'review-start').click(); continue; }", "if (await list.count()) { await T(page, 'review-start').click(); await T(page, 'check-one-by-one').click(); continue; }"],
  [routing, 'import { T, listReady, sizeWords } from', 'import { T, openList, sizeWords, start } from'],
  [routing, '"Check them" on the card opens Values to check for the Home person: only the 2 doubtful values are listed, in one report with 0 of 2 checked', '"Check them" on the card opens the page of the only report that waits, with its 2 doubtful values; Values to check lists that report with 0 of 2 checked'],
  [routing, "  expect(await listReady(page)).toBe('list');\n", `  await expect(T(page, 'check-title')).toHaveText('2 values to check');
  await expect(page.locator('[data-testid^="check-row-"]')).toHaveCount(2);
  for (const marker of ['NEUT_PCT', 'LYMPH_PCT'] as const) await expect(T(page, 'check-row-' + routed.ids[marker]), marker).toBeVisible();
  expect(await openList(page)).toBe('list');
`],
  [routing, "toHaveText('Start checking');\n  await T(page, 'review-start').click();\n", "toHaveText('Start checking');\n  await start(page);\n"],
  [routing, "await T(page, 'review-card-check').click(); await listReady(page);\n  await T(page, 'review-start').click();\n", "await T(page, 'review-card-check').click();\n  await T(page, 'check-one-by-one').click();\n"],
  [top, 'import { T, checkReady, openList,', 'import { T, checkReady, listReady, openList,'],
  [top, 'seedReviewWorld } from', 'seedReviewWorld, start } from'],
  [top, "        await T(page, 'review-start').click();\n        await pictureAtTop(", '        await start(page);\n        await pictureAtTop('],
  [top, "        await T(page, 'review-check-back').click();\n", "        await T(page, 'review-check-back').click(); await listReady(page);\n"],
  [top, "        await T(page, 'review-start').click();\n        await checkReady(page);\n", '        await start(page);\n'],
  [top, '        await page.goBack();\n', '        await page.goBack(); await listReady(page);\n'],
  [top, "      await T(page, percent === 100 ? 'review-start' : 'review-yes').click();\n", "      if (percent === 100) await start(page); else await T(page, 'review-yes').click();\n"],
  [top, "  await T(page, 'review-start').click();\n  const values", '  await start(page);\n  const values'],
  [card, "  await T(page, 'review-start').click();\n", "  await T(page, 'check-one-by-one').click();\n"],
  [values, "  await openList(page); await start(page);\n  const first = await text(", "  await openValue(page, idOf(w, 'LDL'));\n  const first = await text("],
  [values, "toHaveText('Unreadable row');\n  await expect(T(page, 'unreadable-line')).toHaveText('@LINE@');\n", "toHaveText('We could not read this row');\n"],
  [values, "  const test2 = T(page, 'unreadable-test');\n", "  await T(page, 'unreadable-choose').check();\n  const test2 = T(page, 'unreadable-test');\n"],
  [values, 'every answer is one PATCH to', 'every answer of one readable value is one PATCH to'],
  [values, 'and the queue reads filter by person and status only', 'and the reads filter by person or report, and status, only'],
  [values, 'raw_text=|unit_original=|taken_on=/', 'raw_text=|unit_original=|taken_on=|printed_name=/'],
  [values, 'expect(q).toMatch(/profile_id=eq\\.[0-9a-f-]{36}/);', 'expect(q).toMatch(/(?:profile_id=eq\\.|document_id=(?:eq\\.|in\\.\\())[0-9a-f-]{36}/);'],
  [signedRow, "  await expect(T(page, 'unreadable-value')).toHaveValue('40');\n  await expect(page.getByLabel('Sign before the number')).toHaveValue('<');\n", "  await expect(T(page, 'unreadable-value')).toHaveValue('<40');\n  await T(page, 'unreadable-choose').check();\n"],
  [notices, "    await T(page, 'unreadable-test').fill('HbA1c');\n", "    await T(page, 'unreadable-choose').check();\n    await T(page, 'unreadable-test').fill('HbA1c');\n"],
  [notices, "    await T(page, 'unreadable-value').fill('6.2');\n", "    await T(page, 'unreadable-value').fill('6.2'); await T(page, 'unreadable-unit').selectOption('%');\n"],
  [notices, "const refuseSaves = (page: Page) => page.route('**/rest/v1/lab_values*', (r) => (r.request().method() === 'PATCH' ?", "const refuseSaves = (page: Page) => page.route(/\\/rest\\/v1\\/(?:lab_values|rpc\\/answer_readings)(?:\\?|$)/, (r) => (r.request().method() === 'PATCH' || r.request().url().includes('/rpc/') ?"],
  [report, "`report-value-see-${valueId}`, 'report-open']);", "`report-value-see-${valueId}`, 'report-add-value', 'report-open']);"],
  [upload, "opens Values to check for the person the report was saved for", "opens the page of the report, for the person it was saved for"],
  [upload, "  await expect(T(page, 'review-title')).toBeVisible();\n  await expect(T(page, 'review-person')).toContainText(member.name);\n  await expect(T(page, 'review-start')).toBeVisible();\n", "  await expect(T(page, 'check-about')).toContainText(member.name);\n  await expect(T(page, 'check-save')).toBeVisible();\n"],
  [upload, "  await expect(T(page, 'review-title')).toBeVisible();\n  await expect(T(page, 'review-start')).toBeVisible();\n", "  await expect(T(page, 'check-title')).toContainText('to check');\n  await expect(T(page, 'check-save')).toBeVisible();\n"],
];
const out = new Map(); const problems = [];
// the line under the old title: amend-less-text, when it is applied first, has shortened it
const LINES = ['We could not read this row. You can type it in.', 'Type it in from the paper.'];
for (const [file, before, newText] of edits) {
  const text = out.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const oldText = LINES.map((l) => before.replace('@LINE@', l)).find((o) => text.includes(o)) ?? before;
  const n = text.split(oldText).length - 1;
  if (n !== 1) problems.push(`${file}: expected 1, found ${n}: ${oldText}`);
  out.set(file, text.replace(oldText, () => newText));
}
if (problems.length > 0) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} replacements in ${out.size} files\n`); process.exit(0); }
if (copy) for (const name of readdirSync(resolve(root, 'e2e/web'))) {
  const file = `e2e/web/${name}`;
  if (!name.endsWith('.spec.ts') || name.startsWith('amended-copy-') || name.startsWith('STORY-127') || out.has(file)) continue;
  const text = readFileSync(resolve(root, file), 'utf8');
  if (text.includes("'./support/review.ts'")) out.set(file, text);
}
for (const [file, text] of out) {
  // a copy: run with the changed helper, beside the test it was made from
  const to = copy ? join(dirname(file), `amended-copy-${basename(file)}`) : file;
  writeFileSync(resolve(root, to), copy ? text.replace("'./support/review.ts'", "'./support/amended-copy-review.ts'") : text);
  process.stdout.write(`${copy ? 'wrote' : 'amended'} ${to}\n`);
}
