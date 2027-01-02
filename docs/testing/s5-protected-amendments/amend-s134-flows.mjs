#!/usr/bin/env node
// Amendment for the Android flows (Maestro) of the new look, by android-qa: what amend-s132-flows.mjs does not cover. Left unapplied; the team lead applies it AFTER amend-s132-flows.mjs, with the code of STORY-132 and STORY-134.
// STEP: the way through the app, or a wait. ASSERTION: what is checked becomes another thing, which the qa-lead has to agree to. 2 to 17 agreed on 2 January 2027, with the lines they gave for 6, 8, 9, 10 and 16.
//   1  STEP       STORY-014 (4 flows): the page that checks a whole report (STORY-134) comes before the screens with one value each: subflows/check-one-by-one.yaml. Back from a value leads to that page first.
//   2  ASSERTION  STORY-014 VR-4: a row that could not be read has the one form of STORY-134: a test of the list, and its unit, are chosen; there is no line "Type it in from the paper."
//   3  ASSERTION  STORY-014: after the first value "Yes" was asserted NOT to be on the screen at 320x640. With the sizes of STORY-129 and STORY-132 it fits under the picture. That the page opens at its top is still shown: the title and
//                 the picture are in view.
//   4  ASSERTION  STORY-013: Home says "2 values to check" in one line that is the button (no "Check them"); with one report that waits it opens the page, with the count in its title.
//   5  ASSERTION  STORY-095, 067, 085: the title of Home is the person's name, not "Home".
//   6  ASSERTION  STORY-025, 057, 015 (report, secure): a row of Reports prints "14 Jun" under its year; the whole date is in what TalkBack says, which is what is read and pressed now. STORY-057 and 071: the date of a report has its own line under the title.
//   7  ASSERTION  STORY-051 (single, two taps): "Last updated" is at the end of the card (STORY-132), so it is scrolled to, last. What the card shows at once is asserted as before.
//   8  ASSERTION  STORY-028: groups "Out of range", "In range", "No range or not sure" in place of "Latest results"; every result is in the list, so there is no "Show all": the cards it used to hide are looked for, and the buttons are not there.
//                 The newest and the longest number are read as the app prints them (2,45,000), inside their own row; in a row in range number and unit are one piece of text.
//   9  ASSERTION  STORY-026: one test alone has its list under the chart at once; no summary line, no "For <name>" (the name stands beside Back). AC-4 (two values of one day) is unchanged.
//  10  ASSERTION  STORY-027: one test alone has no legend; it is there as soon as a second test is added.
//  11  ASSERTION  STORY-084: the date of a row is the link to its report; of a deleted report it is plain text. The details of that value are opened from its row. The count "13 results" is no longer said.
//  12  ASSERTION  STORY-015 (chart): a test with one result has no list; the second way to the page is the date beside the value.
//  13  STEP       STORY-026 in Calm: the way back up to "Back" gets 30 s in place of 6.
//  14  ASSERTION  STORY-114 (owner, viewer): a test with one result has no list. The second way to correct is the value itself, which opens the same details; the viewer's page has no "Correct" at its end nor at its top. (Agreed, with the look beside "Add a test".)
//  15  STEP       STORY-117: one report waits, so Home opens its page at once, with "1 value to check" in the title; "Check one at a time" leads to the value, and two times Back to Home. The word "Unverified" beside the newest value has
//                 another id in the new chart; in Calm the old one.
//  16  ASSERTION  STORY-117: the shorter sentence of the saved page, as the clinical review released it on 2 January 2027. In Standard the line "1 value is waiting to be checked." goes with it; that one value waits
//                 is now said by the button "Check 1 value", which is asserted in its place. Calm keeps the line, and there it is asserted as before.
//  17  ASSERTION  STORY-093: the title of Home is the person's name (see 5), which has no translation. The accented text is looked for in the person button around it ("Showing: <name>"), and the English word is not there.
//                 Quarantined (issue #3): a failure is only a warning, so its result is read by hand.
//  18  ASSERTION  STORY-057: the line "3 values are in Trends. 1 value is waiting ..." is gone from a report (design and clinical review, 2 January 2027). That the values part stands on the page, and that one value waits, is asserted at the button
//                 "1 value to check"; the line is asserted not to be there. NOT YET AGREED by the qa-lead.
//
//   node docs/testing/s5-protected-amendments/amend-s134-flows.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s134-flows.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// ---- steps in YAML
const find = (id) => `- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: ${id}\n`;
const seen = (id, text) => `- assertVisible:\n    id: ${id}\n${text === undefined ? '' : `    text: "${text}"\n`}`;
const unseen = (id) => `- assertNotVisible:\n    id: ${id}\n`;
const tap = (id) => `- tapOn:\n    id: ${id}\n`;
const wait = (id, ms) => `- extendedWaitUntil:\n    visible:\n      id: ${id}\n    timeout: ${ms}\n`;
const scroll = (id, direction, ms, more = '') => `- scrollUntilVisible:\n    element:\n      id: ${id}\n${more}    direction: ${direction}\n    timeout: ${ms}\n`;
/** As in STORY-014: the element in the middle of the screen. */
const centred = (id, ms) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    centerElement: true\n    timeout: ${ms}\n`;

/** To an element of a page that adds a report. */
const to = (id) => `- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: ${id}\n`;
/** Steps for one look only. */
const onlyIn = (when, steps) => `- runFlow:\n    when:\n      true: \${${when}}\n    commands:\n${steps.replace(/^(?=.)/gm, '      ')}`;

/** STORY-028: the number of the card `<which>_CODE`, as the app prints it, in the row of that card. */
const printed = (which) => `- runScript:\n    file: subflows/group-number.js\n    env:\n      NUMBER: \${${which}_VALUE}\n${find(`summary-card-\${${which}_CODE}`)}- assertVisible:\n    text: "\${output.grouped}( .*)?"\n    childOf:\n      id: summary-card-\${${which}_CODE}\n`;

const START = tap('review-start');
/** From the list of reports to the first value that waits. */
const START_ONE = `${START}# the page of the whole report comes first (STORY-134)\n- runFlow:\n    file: subflows/check-one-by-one.yaml\n`;
const BACK = tap('review-check-back');
/** From a value to the list of reports: over the page of the report. */
const BACK_TO_LIST = `${BACK}# back to the page of the whole report, then to the list (STORY-134)\n${wait('check-title', 30000)}${tap('check-back')}`;
const P = '7e000000-0000-4000-8000-0000000003'; // the results of seed-trends-data.ts
const dates = (times, ...days) => days.map((d, i) => [`"${d}"`, `".*${d}.*"`, Array.isArray(times) ? times[i] : times]);

// [file, changes]; a change is [old, new, how often the old text is in the file], or { from, until, to }: all from `from` up to `until`, which stays ('' is the end of the file). Applied in order.
const PLAN = [
  ['e2e/mobile/STORY-013-routing.yaml', [
    [seen('review-card-check', 'Check them'), `# the line itself is the button (STORY-132)\n${seen('review-card-check', '${WAITING_COUNT} values to check')}`, 1],
    [`${wait('review-start', 30000)}- assertVisible:\n    id: review-title\n    text: "\${WAITING_COUNT} values to check"`,
      '# one report waits, so its page opens at once, with the count in its title (STORY-134)\n- extendedWaitUntil:\n    visible:\n      id: check-title\n      text: "${WAITING_COUNT} values to check"\n    timeout: 30000\n- assertNotVisible:\n    id: review-title', 1],
  ]],
  ['e2e/mobile/STORY-014-ai-and-rest.yaml', [
    [START, START_ONE, 1],
    [BACK, BACK_TO_LIST, 1],
    [unseen('review-yes'), '', 1],
  ]],
  ['e2e/mobile/STORY-014-value-review-calm.yaml', [
    [START, START_ONE, 1],
    [BACK, BACK_TO_LIST, 1],
  ]],
  ['e2e/mobile/STORY-014-notices-open.yaml', [
    [START, START_ONE, 1],
  ]],
  ['e2e/mobile/STORY-014-value-review.yaml', [
    [START, START_ONE, 3],
    [BACK, BACK_TO_LIST, 2],
    ['# opens at the top, the answers not on screen (design, 320x640)\n', '# opens at the top: its title and the picture of the row are in view\n', 5],
    [unseen('review-yes'), '', 5],
    [`${scroll('unreadable-line', 'DOWN', 20000)}${seen('unreadable-line', 'Type it in from the paper.')}`, '', 1],
    [`${centred('unreadable-test', 20000)}${tap('unreadable-test')}`,
      `# the printed name is kept unless a test of the list is chosen (STORY-134)\n${['unreadable-choose', 'unreadable-test'].map((id) => `${centred(id, 20000)}${tap(id)}`).join('')}`, 1],
    ['- inputText: "6.2"\n', `- inputText: "6.2"\n- runFlow:\n    file: subflows/find-above-keyboard.yaml\n    env:\n      ID: unreadable-unit-%\n${tap('unreadable-unit-%')}`, 1],
  ]],
  ...['STORY-095-api36-smoke', 'STORY-067-accept-invite', 'STORY-085-google-signin'].map((f) => [`e2e/mobile/${f}.yaml`, [[seen('home-title', 'Home'), seen('home-title', 'Sita Sister'), 1]]]),
  ['e2e/mobile/STORY-025-timeline.yaml', [
    ['- assertVisible: "14 Jun 2026"\n', '- assertVisible: ".*14 Jun 2026.*"\n# printed under its year\n- assertVisible: "14 Jun"\n', 1],
    ...dates([1, 2, 2, 6], '14 Jun 2026', '10 Jul 2024', '5 Jan 2024', '1 Mar 2016'),
  ]],
  ['e2e/mobile/STORY-057-report-screen.yaml', [
    ['- assertVisible: "Lab report, 14 Jun 2026"\n', `${seen('report-title', 'Lab report')}${seen('report-date', '14 Jun 2026')}`, 1],
    ['- tapOn: "14 Jun 2026"\n', '- tapOn: ".*14 Jun 2026.*"\n', 1],
    [scroll('report-values-line', 'DOWN', 20000) + seen('report-values-line'), scroll('report-check', 'DOWN', 20000) + seen('report-check', '1 value to check') + unseen('report-values-line'), 1],
    ...dates(2, '2 Feb 2025'),
  ]],
  ['e2e/mobile/STORY-071-activity-reports.yaml', [
    ['- assertVisible: "Lab report, 14 Mar 2026"\n', `${seen('report-title', 'Lab report')}${seen('report-date', '14 Mar 2026')}`, 1],
  ]],
  ['e2e/mobile/STORY-015-source-link-report.yaml', dates(2, '14 Jun 2026')],
  ['e2e/mobile/STORY-015-secure-report.yaml', dates(2, '14 Jun 2026')],
  ['e2e/mobile/STORY-051-emergency-card-single.yaml', [
    [seen('ec-last-updated'), `# the date is at the end of the card (STORY-132)\n${scroll('ec-last-updated', 'DOWN', 20000)}${seen('ec-last-updated')}`, 1],
  ]],
  ['e2e/mobile/STORY-051-emergency-card-two-taps.yaml', [
    [seen('ec-last-updated'), '', 1],
    [seen('ec-call'), `${seen('ec-call')}# the date is at the end of the card (STORY-132)\n${scroll('ec-last-updated', 'DOWN', 20000)}${seen('ec-last-updated')}`, 1],
  ]],
  ['e2e/mobile/STORY-028-health-summary.yaml', [
    ['summary-status-${OUT_CODE}-word', 'summary-status-${OUT_CODE}', 3],
    { from: scroll('summary-latest-title', 'DOWN', 120000), until: '# nothing on the summary ends in an ellipsis',
      to: `${scroll('summary-in-range', 'DOWN', 120000, '    visibilityPercentage: 10\n')}- assertVisible: "In range"\n# a result stands in the group its own report puts it in, so these are looked for both ways (STORY-132). The number is read as it is printed, in its own row: "94 mg/dL" in one piece, or "2,45,000" above its unit\n${printed('LATEST')}${printed('BIG')}` },
    { from: '# "Show all <n> out of range" is reachable', until: '# SC-12 offline after the summary is drawn',
      to: `# every result is in the list at once (STORY-132 AC6): those that "Show all" used to bring, and no such button\n${['summary-card-${MANY_OUT_HIDDEN_CODE}', 'summary-card-${MANY_LATEST_HIDDEN_CODE}'].map((id) => `${scroll(id, 'DOWN', 120000, '    visibilityPercentage: 50\n')}${seen(id)}`).join('')}${unseen('summary-out-more')}${unseen('summary-latest-more')}` },
  ]],
  ['e2e/mobile/STORY-026-trend-chart.yaml', [
    { from: find('trend-summary-1'), until: '# AC-4: the day with two glucose values',
      to: `${unseen('trend-loading')}# whose test it is stands beside Back (STORY-132)\n${find('trend-back')}- assertVisible: "Olive Owner"\n` },
    { from: '# AC-8: "Show as list" is the guaranteed path', until: scroll('disclaimer-footer', 'DOWN', 60000),
      to: `# AC-8: one test alone has its list under the chart at once (STORY-132): every result in words, each date a link to its report\n${scroll('trend-table-1', 'DOWN', 20000, '    visibilityPercentage: 30\n')}${seen('trend-table-1')}- scrollUntilVisible:\n    element:\n      text: "See on report: .*14 Mar 2026"\n    direction: DOWN\n    timeout: 15000\n- assertVisible: "See on report: .*14 Mar 2026"\n${seen('"trend-row-[0-9a-f-]+"', '.*14 Mar 2026.*(108|112).*High.*')}` },
    { from: '# back to the chart, and out: the disclaimer', until: '- scrollUntilVisible:\n    element:\n      id: trend-back\n    direction: UP\n', to: '# and out: the disclaimer is the last thing on the screen\n' },
    ['      id: trend-back\n    direction: UP\n    timeout: 6000\n', '      id: trend-back\n    direction: UP\n    timeout: 30000\n', 1],
  ]],
  ['e2e/mobile/STORY-026-trend-chart-calm.yaml', [
    ['      id: trend-back\n    direction: UP\n    timeout: 6000\n', '      id: trend-back\n    direction: UP\n    timeout: 30000\n', 1],
  ]],
  ['e2e/mobile/STORY-027-multi-marker.yaml', [
    { from: scroll('trend-legend-1-CHOL_TOTAL', 'DOWN', 15000), until: '# add HDL, then LDL', to: `# one test alone has no legend (STORY-132): its place would be between the chart and the list\n${scroll('trend-table-1', 'DOWN', 20000, '    visibilityPercentage: 10\n')}${unseen('trend-legend-1-CHOL_TOTAL')}` },
  ]],
  ['e2e/mobile/STORY-084-source-deleted.yaml', [
    { from: find('trend-summary-1'), until: '# the chart opens at the latest years', to: '' },
    [tap(`trend-point-${P}ef`), `# from its row: 13 points on a narrow chart lie closer together than a finger (STORY-132)\n${find(`trend-row-${P}ef`)}${tap(`trend-row-${P}ef`)}`, 1],
    [`trend-table-source-${P}ef-chip-sourceDeleted`, `trend-table-status-${P}ef-chip-sourceDeleted`, 2],
    { from: `# look where it would be, both ways, before saying it is not there\n- scrollUntilVisible:\n    element:\n      id: trend-row-see-${P}ef\n`, until: '',
      to: `# the date of a row is the link to its report (clinical decision, 2 Jan 2027): of this one it is plain text, of the next it is a link\n${find(`trend-row-date-${P}ef`)}${seen(`trend-row-date-${P}ef`, '15 Jun 2016')}${find(`trend-row-date-${P}f2`)}${seen(`trend-row-date-${P}f2`, 'See on report: .*')}` },
  ]],
  ['e2e/mobile/STORY-117-auto-accept.yaml', [
    { from: wait('review-start', 30000), until: wait('review-check-title', 30000),
      to: '# one report waits, so its page opens at once, with the count in its title (STORY-134)\n- extendedWaitUntil:\n    visible:\n      id: check-title\n      text: "1 value to check"\n    timeout: 30000\n- runFlow:\n    file: subflows/check-one-by-one.yaml\n' },
    { from: '# looked at, not answered\n', until: '# the five sure values are in the list of tests',
      to: `# looked at, not answered: back to the page of the report, and from there to Home\n${BACK}${wait('check-title', 30000)}${tap('check-back')}${wait('home-title', 20000)}` },
    ['trend-latest-chip-unverified', 'trend-latest-(status-)?chip-unverified', 3],
    [String.raw`5 of them are in Trends, marked \"Unverified\"\\. Compare them with your own copy\\.`, String.raw`5 values in Trends, unverified\\. Compare them with your own copy\\.`, 1],
    [`${to('upload-values-waiting')}${seen('upload-values-waiting', String.raw`1 value is waiting to be checked\\..*`)}`,
      `# Calm says it in words; in Standard the button says it (released words, 2 Jan 2027)\n${onlyIn("LOOK == 'calm'", to('upload-values-waiting') + seen('upload-values-waiting', String.raw`1 value is waiting to be checked\\..*`))}${onlyIn("LOOK != 'calm'", to('upload-check-values') + seen('upload-check-values', 'Check 1 value') + to('upload-done'))}`, 1],
  ]],
  ['e2e/mobile/STORY-093-pseudo-locale.yaml', [
    [seen('home-title', String.raw`.*[\\u00C0-\\u024F].*`),
      `# the title is the person's name (STORY-132): the words around it are in the button that holds it\n${wait('home-title', 30000)}${seen('whose-button', String.raw`.*[\\u00C0-\\u024F].*`)}- assertNotVisible: "Showing: .*"\n`, 1],
  ]],
  ['e2e/mobile/STORY-114-correct-value.yaml', [
    { from: '# "Show as list": the same value, and the second way in (AC-1)', until: wait('value-sheet', 15000),
      to: `# the second way in (AC-1): the value itself, large above the chart, opens the same details (STORY-132; one result has no list). "Something else" needs words\n${find('trend-latest-status-corrected')}${seen('trend-latest', '.*38.*corrected.*')}${tap('trend-latest')}${wait('trend-details', 15000)}${find('trend-change-${HDL_ID}')}${seen('trend-change-${HDL_ID}', '.*Correct HDL cholesterol, 38 mg/dL, 14 Jun 2026.*')}${tap('trend-change-${HDL_ID}')}` },
    ['trend-table-corrected-${HDL_ID}', 'trend-latest-status-corrected', 2],
  ]],
  ['e2e/mobile/STORY-114-correct-value-viewer.yaml', [
    { from: '# one test alone: its list stands under the chart (STORY-132)\n', until: find('disclaimer-footer'),
      to: `# one result has no list (STORY-132): its value and status stand above the chart\n${find('trend-latest-status-word')}${seen('trend-latest-status-word')}` },
    { from: `# Go where the button would be, both ways, before saying it is not there: an off-screen one must not pass. This also gives her role time to load.\n- scrollUntilVisible:\n    element:\n      id: trend-row-change-\${HDL_ID}\n`, until: '',
      to: `# no "Correct" at the end of the page, beside "Add a test" (where a list and its buttons would be), and at the top\n- assertNotVisible: ".*Correct .*"\n${find('trend-add')}- assertNotVisible: ".*Correct .*"\n${find('trend-latest')}- assertNotVisible: ".*Correct .*"\n` },
  ]],
  ['e2e/mobile/STORY-015-source-link.yaml', [
    { from: '# one test alone: its list stands under the chart (STORY-132)\n', until: wait('report-page-back', 30000),
      to: `# one result has no list: the date beside the value is the second way to the page (clinical decision, 2 Jan 2027)\n${find('trend-latest-date')}${seen('trend-latest-date', 'See on report: .*')}${tap('trend-latest-date')}` },
    [wait('trend-table-1', 15000), wait('trend-latest-date', 15000), 1],
  ]],
];

const out = [];
for (const [file, changes] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  const stop = (what) => { process.stderr.write(`${file}: ${what}; nothing written (already applied, or amend-s132-flows.mjs is not yet)\n`); process.exit(1); };
  for (const ch of changes) {
    if (Array.isArray(ch)) {
      const [from, to, times] = ch;
      const found = text.split(from).length - 1;
      if (found !== times) stop(`expected ${JSON.stringify(from.slice(0, 120))} ${times} times, found it ${found} times`);
      text = text.split(from).join(to);
    } else {
      const at = text.indexOf(ch.from);
      const end = at < 0 ? -1 : ch.until === '' ? text.length : text.indexOf(ch.until, at + ch.from.length);
      if (at < 0 || end < 0) stop(`${at < 0 ? 'did not find' : 'found no end for'} ${JSON.stringify(ch.from.slice(0, 120))}`);
      text = text.slice(0, at) + ch.to + text.slice(end);
    }
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (!check) writeFileSync(path, text);
  process.stdout.write(`${check ? 'would change' : 'changed'} ${file}\n`);
}
