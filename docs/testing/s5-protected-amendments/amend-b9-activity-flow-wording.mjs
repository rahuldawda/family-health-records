#!/usr/bin/env node
// Amendment to ONE PROTECTED flow (qa-lead, 22 Dec 2026, team lead decision A): e2e/mobile/STORY-071-activity-reports.yaml expected "added a bill for" on the trashed report (r2). Contract Q13 and the build
// read a report that is in Trash or purged as "a report" (its type may no longer be readable), so the row reads "... added a report for ...". Both lines change; nothing else.
// The web spec agrees already: its only "added a bill for" check is on a report that still exists (t4), and its trashed-report checks read "a report".
//   node docs/testing/s5-protected-amendments/amend-b9-activity-flow-wording.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-activity-flow-wording.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const F = 'e2e/mobile/STORY-071-activity-reports.yaml';
const edits = [
  [F, '- assertVisible: ".*added a bill for .*"', '- assertVisible: ".*added a report for .*"'],
  [F, '- tapOn: ".*added a bill for .*"', '- tapOn: ".*added a report for .*"'],
];
const texts = new Map([[F, readFileSync(resolve(root, F), 'utf8')]]);
const problems = edits.filter(([f, old]) => texts.get(f).split(old).length - 1 !== 1).map(([f, old]) => `${f}: expected the old text exactly once: ${old}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [f, old, neu] of edits) texts.set(f, texts.get(f).replace(old, () => neu));
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
