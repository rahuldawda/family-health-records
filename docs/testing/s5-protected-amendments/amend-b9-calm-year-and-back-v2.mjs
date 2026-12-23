#!/usr/bin/env node
// Amendment to a PROTECTED flow (S5-B9, e2e/mobile/STORY-025-timeline.yaml), proposed by react-developer, 23 Dec 2026, design review of PR #113. NEEDS THE QA-LEAD: it ADDS assertions (the flow had no Calm part). On Android Calm "Go to year"
// and Back from a report did not scroll.
// v2 (qa-lead, 23 Dec 2026): scrollUntilVisible before the two look cards and the year option (CLAUDE.md, Maestro rules), and the switch back to Standard is now checked (tab-home). No assertion of v1 removed. The new part switches to Calm, jumps to 2016, opens that report, goes Back, and switches to Standard again. UNRUN: Maestro runs only in CI.
//
//   node docs/testing/s5-protected-amendments/amend-b9-calm-year-and-back-v2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-calm-year-and-back-v2.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-025-timeline.yaml';
const old = `- scrollUntilVisible:
    element:
      text: ".*2 Feb 2025.*"
    direction: DOWN
    timeout: 20000
- assertVisible: ".*2 Feb 2025.*"
`;
const added = `# Calm: "Go to year" moves the list, and Back from a report returns to the row
- tapOn:
    id: tab-home
- scrollUntilVisible:
    element:
      id: settings-open
    direction: DOWN
    timeout: 20000
- tapOn:
    id: settings-open
- scrollUntilVisible:
    element:
      id: settings-look
    direction: DOWN
    timeout: 20000
- tapOn:
    id: settings-look
- scrollUntilVisible:
    element:
      id: look-choice-calm
    direction: DOWN
    timeout: 20000
- tapOn:
    id: look-choice-calm
- tapOn:
    id: look-submit
- extendedWaitUntil:
    visible:
      id: calm-tab-reports
    timeout: 30000
- tapOn:
    id: calm-tab-reports
- extendedWaitUntil:
    visible:
      id: reports-list
    timeout: 30000
- scrollUntilVisible:
    element:
      id: reports-go-year
    direction: DOWN
    timeout: 20000
- tapOn:
    id: reports-go-year
- scrollUntilVisible:
    element:
      id: reports-years-option-2016
    direction: DOWN
    timeout: 20000
- tapOn:
    id: reports-years-option-2016
# no scrolling here: the choice itself must have moved the list
- assertVisible:
    id: reports-year-2016
- tapOn: "1 Mar 2016"
- extendedWaitUntil:
    visible:
      id: report-title
    timeout: 20000
- back
- extendedWaitUntil:
    visible:
      id: reports-list
    timeout: 20000
# no scrolling here either: Back must have returned to the row
- assertVisible: "1 Mar 2016"
# back to Standard, so that later flows find the look they expect
- scrollUntilVisible:
    element:
      id: settings-open
    direction: UP
    timeout: 20000
- tapOn:
    id: settings-open
- scrollUntilVisible:
    element:
      id: settings-look
    direction: DOWN
    timeout: 20000
- tapOn:
    id: settings-look
- scrollUntilVisible:
    element:
      id: look-choice-standard
    direction: DOWN
    timeout: 20000
- tapOn:
    id: look-choice-standard
- tapOn:
    id: look-submit
- extendedWaitUntil:
    visible:
      id: tab-home
    timeout: 30000
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1 || !text.endsWith(old)) { process.stderr.write(`${file}: expected the old text exactly once, at the end; found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once, at the end\n'); process.exit(0); }
writeFileSync(resolve(root, file), text + added);
process.stdout.write(`amended ${file}\n`);
