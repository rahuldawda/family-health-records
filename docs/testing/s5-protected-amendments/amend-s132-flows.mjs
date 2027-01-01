#!/usr/bin/env node
// Amendment for STORY-132, the Android flows (Maestro): only the steps whose way through the app is another one in Standard. Left unapplied; the team lead applies it with the code of STORY-132. Two checks become others: number 2, and in STORY-015-source-link-report the words "See on report" after the way back (they are in the sheet now; the row is looked for).
// UNRUN: flows run only in CI. The other flows that read Standard Home, a chart or a report (STORY-026, 027, 028, 051, 057, 084, 114, 117) need android-qa with a CI run; see the report of STORY-132.
//   1. "More" is gone: Family is a tab, Activity and Settings stand behind the person's name on Home.
//   2. Both text-size steps: the bottom bar stays in one row at every size, so what shows that JavaScript was told the text size is the emergency card, which stands under the name at 200% and beside it at the normal size.
//   3. The colours are in Settings itself; a new install reads "green".
//   4. "See on report" is in the sheet of a value's row.
//   5. One test alone has its list under the chart at once, so "Show as list" is not pressed there.
//
//   node docs/testing/s5-protected-amendments/amend-s132-flows.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s132-flows.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const TOGGLE = '- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: trend-list-toggle-1\n- tapOn:\n    id: trend-list-toggle-1\n';
const LISTED = '# one test alone: its list stands under the chart (STORY-132)\n';
const FIND_SEE = '      ID: report-value-see-${HDL_ID}\n- tapOn:\n    id: report-value-see-${HDL_ID}\n';
const ROW_THEN_SEE = '      ID: report-value-${HDL_ID}\n- tapOn:\n    id: report-value-${HDL_ID}\n- extendedWaitUntil:\n    visible:\n      id: report-value-see-${HDL_ID}\n    timeout: 10000\n- tapOn:\n    id: report-value-see-${HDL_ID}\n';

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['e2e/mobile/subflows/open-family.yaml', [
    ['the More tab (`tab-more`), then the Family row (`more-family`); ids from docs/testing/SLICE3_UI_CONTRACT.md section 5a.', 'the Family tab (`tab-family`, STORY-132 AC10).', 1],
    ['- tapOn:\n    id: tab-more\n- tapOn:\n    id: more-family\n', '- tapOn:\n    id: tab-family\n', 1],
  ]],
  ['e2e/mobile/subflows/open-activity.yaml', [
    ['the More tab (`tab-more`), then the Activity row (`more-activity`); ids from the UI contract section 5a.', "the person's name (`whose-button`), then Activity in the sheet (`more-activity`, STORY-132 AC10).", 1],
    ['- tapOn:\n    id: tab-more\n- tapOn:\n    id: more-activity\n', '- tapOn:\n    id: whose-button\n- scrollUntilVisible:\n    element:\n      id: more-activity\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: more-activity\n', 1],
  ]],
  ['e2e/mobile/STORY-001-text-size-open.yaml', [
    ['Home has its tabs in one row,', 'Home has the emergency card beside the name,', 1],
    ['- assertVisible:\n    id: tab-more\n- assertNotVisible:\n    id: tab-more\n    below:\n      id: tab-home\n', '- assertVisible:\n    id: home-emergency\n- assertNotVisible:\n    id: home-emergency\n    below:\n      id: home-title\n', 1],
  ]],
  ['e2e/mobile/STORY-001-text-size-large.yaml', [
    ['Cancel leads to Home, whose tabs stand in two rows. The layout asks', 'Cancel leads to Home, where the emergency card stands under the name. The layout asks', 1],
    ['so two rows prove that', 'so the card under the name proves that', 1],
    ['      id: tab-more\n      below:\n        id: tab-home\n', '      id: home-emergency\n      below:\n        id: home-title\n', 1],
  ]],
  ['e2e/mobile/STORY-001-text-size-normal.yaml', [
    ['the tabs are in one row again,', 'the emergency card is beside the name again,', 1],
    ['      id: tab-more\n      below:\n        id: tab-home\n', '      id: home-emergency\n      below:\n        id: home-title\n', 1],
    ['- assertVisible:\n    id: tab-more\n', '- assertVisible:\n    id: home-emergency\n', 1],
  ]],
  ['e2e/mobile/STORY-001-upload-viewer.yaml', [
    ['- tapOn:\n    id: tab-more\n- assertNotVisible:\n    id: add-report\n', '- tapOn:\n    id: tab-family\n- assertNotVisible:\n    id: add-report\n', 1],
  ]],
  ['e2e/mobile/STORY-088-delete-account.yaml', [
    ['- assertNotVisible:\n    id: tab-more\n', '- assertNotVisible:\n    id: tab-family\n', 1],
  ]],
  ['e2e/mobile/STORY-102-live-form.yaml', [
    ['cool-system-light', 'green-system-light', 2],
  ]],
  ['e2e/mobile/STORY-102-live-look.yaml', [
    ['- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: settings-look\n- tapOn:\n    id: settings-look\n', '# Standard has light and dark in Settings itself (STORY-132 AC4)\n', 1],
  ]],
  ['e2e/mobile/STORY-015-source-link-report.yaml', [
    [FIND_SEE, ROW_THEN_SEE, 1],
    ['      ID: report-value-see-${HDL_ID}\n- assertVisible:\n    id: report-value-see-${HDL_ID}\n    text: "See on report.*"\n', '      ID: report-value-${HDL_ID}\n- assertVisible:\n    id: report-value-${HDL_ID}\n', 1],
  ]],
  ['e2e/mobile/STORY-015-secure-report.yaml', [
    [FIND_SEE, ROW_THEN_SEE, 1],
  ]],
  ['e2e/mobile/STORY-015-source-link.yaml', [[TOGGLE, LISTED, 1]]],
  ['e2e/mobile/STORY-084-source-deleted.yaml', [[TOGGLE, LISTED, 1]]],
  ['e2e/mobile/STORY-114-correct-value.yaml', [[TOGGLE, LISTED, 1]]],
  ['e2e/mobile/STORY-114-correct-value-viewer.yaml', [[TOGGLE, LISTED, 1]]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  // a file is done when the new text of its last line is there and the old one is not
  const [lastOld, lastNew] = subs[subs.length - 1];
  if (!text.includes(lastOld) && text.includes(lastNew)) { out.push([path, null, file]); continue; }
  for (const [a, b, n] of subs) {
    const found = text.split(a).length - 1;
    if (found !== n) { process.stderr.write(`${file}: expected "${a}" ${n} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
