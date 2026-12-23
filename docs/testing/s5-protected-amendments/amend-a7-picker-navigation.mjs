#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (androidqa, 21 Dec 2026), S5-A7, for qa-lead approval: PR #94, the android job on c824ddd failed STORY-001-upload-file at `Tap on "Downloads"` (17 s, then
// "Element not found: Downloads"). The three flows open the system picker (DocumentsUI, API 36) and, when their file is not listed, tap "Downloads" once with no wait, no roots drawer and no retry; when
// the picker opens on Recent with the drawer closed, "Downloads" is not on the screen and the tap fails. The shared subflow e2e/mobile/subflows/pick-from-downloads.yaml (not protected) now does the
// navigation robustly (waits on what the screen must show, opens the roots, scrolls, retries up to 3 times, matches a name the picker shortened). The only change here: each of the three flows calls that
// subflow in place of its own one-line `tapOn: "Downloads"` and the tap on the file. The assertions, the ids and the expected outcomes of every flow are unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-a7-picker-navigation.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-picker-navigation.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const block = (file) => `# the system picker: open Downloads if it is not already showing the file\n- runFlow:\n    when:\n      notVisible: "${file}"\n    commands:\n      - tapOn: "Downloads"\n- tapOn: "${file}"\n`;
const call = (file) => `# the system picker: pick the file from Downloads (the shared subflow opens the roots, waits, scrolls and retries)\n- runFlow:\n    file: subflows/pick-from-downloads.yaml\n    env:\n      FILE: "${file}"\n`;
const edits = [
  ['e2e/mobile/STORY-001-upload-file.yaml', 'fhr-fixture-report.pdf'],
  ['e2e/mobile/STORY-006-optimise.yaml', 'fhr-fixture-scan.pdf'],
  ['e2e/mobile/STORY-007-page-removal.yaml', 'fhr-fixture-removal.pdf'],
].map(([file, name]) => ({ file, old: block(name), neu: call(name) }));

// STORY-006 and STORY-007 may not carry the leading comment line: the match is on the commands, and the comment line is added in front.
const problems = [];
const texts = new Map();
for (const e of edits) {
  let text = readFileSync(resolve(root, e.file), 'utf8');
  let old = e.old;
  if (text.split(old).length - 1 !== 1) old = old.split('\n').slice(1).join('\n'); // without the comment line
  const n = text.split(old).length - 1;
  if (n !== 1) problems.push(`${e.file}: expected the old text exactly once, found ${n}: ${old.split('\n')[0].slice(0, 70)}`);
  texts.set(e.file, { text, old, neu: e.neu });
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, { text, old, neu }] of texts) writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
