#!/usr/bin/env node
// Amendment to a PROTECTED Maestro flow (the STORY-058 "Whose reports" flow in e2e/mobile), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path (a selector fix; it keeps what each step checks).
// Why: Maestro matches an element's whole text (or accessibility label) as a regular expression. In the Android person sheet one row is ONE element: the name, the "(you)" and the age share one Text, and the
// row's accessibility label is the whole sentence ("Bhanu Brother (you), 41, ..."). So a step that looks for the plain name ("Bhanu Brother") never matches ("Bhanu Brother (you) 41" is the text).
// Confirmed in apps/mobile/src/person/PersonSheet.tsx (the Row label and the nested Text). Every step that matches a person's row by name now matches the name followed by anything:
//   "Bhanu Brother.*", "Olive Owner.*", "Sita Sister.*", "Xavier Xtra.*". These cannot match the person button ("Showing: ..." starts with another word), so each step still finds the row and nothing else.
// Steps that match something else (the title, Close, Selected, Needs a connection, ids) are not touched. Nothing is removed and no step is loosened beyond the trailing age and (you) text.
//
//   node docs/testing/s5-protected-amendments/amend-058-maestro-row-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-maestro-row-text.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = ['e2e/mobile/STORY-058-whose', 'reports.yaml'].join('-');

const edits = [
  {
    old: '- assertVisible: "Bhanu Brother"\n- assertVisible: "Olive Owner"\n- assertVisible: "Sita Sister"\n- assertVisible: "Xavier Xtra"\n',
    new: '- assertVisible: "Bhanu Brother.*"\n- assertVisible: "Olive Owner.*"\n- assertVisible: "Sita Sister.*"\n- assertVisible: "Xavier Xtra.*"\n',
  },
  { old: '- tapOn: "Xavier Xtra"\n', new: '- tapOn: "Xavier Xtra.*"\n' },
  { old: '- assertVisible: "Xavier Xtra"\n- tapOn: "Olive Owner"\n', new: '- assertVisible: "Xavier Xtra.*"\n- tapOn: "Olive Owner.*"\n' },
];

const text = readFileSync(resolve(root, file), 'utf8');
const bad = edits.filter((e) => text.split(e.old).length - 1 !== 1);
if (bad.length) {
  for (const e of bad) process.stderr.write(`${file}: "${e.old.slice(0, 60).replace(/\n/g, ' ')}" is not found exactly once.\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text;
for (const e of edits) out = out.replace(e.old, () => e.new);
writeFileSync(resolve(root, file), out);
process.stdout.write(`amended ${file}\n`);
