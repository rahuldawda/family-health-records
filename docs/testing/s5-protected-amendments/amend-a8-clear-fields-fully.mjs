#!/usr/bin/env node
// Amendment to FOUR PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-A8, fast path: how a field is emptied changes, and assertions are only ADDED. No assertion, value or driver check is changed or removed.
// Job 158246353283, STORY-011-metadata-confirm: the flow passed, but the saved row had a 24-character lab (the typed "Edited Lab Name", 15, plus 9) and a 19-character doctor (14 plus 5). Cause: `tapOn` taps the middle
// of the field, inside the suggested text, and `eraseText` only sends Backspace (maestro cli-2.14.0, MaestroDriverService.eraseAllText), so the text after the cursor stayed. The product is not at fault: the field is a
// controlled TextInput and the suggestion is read once, when the review form is first made (UploadReview.tsx, useState initialiser).
// Now: subflows/clear-field.yaml empties the field (tap at the right edge, Backspace, twice), the flow taps the right edge again and deletes once more before typing, and after typing the flow asserts that the field
// holds exactly what was typed (Maestro matches `text` against the whole value), so a tail fails in the flow and not only in the driver's row check.
//
//   node docs/testing/s5-protected-amendments/amend-a8-clear-fields-fully.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-clear-fields-fully.mjs
//   node ... --root <dir>     apply to another checkout
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const enter = '# Enter submits and blurs a single-line field, so the keyboard closes without Back (Back on the review step is Cancel)\n- pressKey: Enter\n';
const holds = (id, text) => `- assertVisible:\n    id: ${id}\n    text: ${text}\n`;
const noDigits = '# the field really is empty: nothing read from it is a run of digits\n- assertNotVisible:\n    id: upload-date\n    text: "[0-9 ./-]*[0-9][0-9 ./-]*"\n';
const erase = (id, n) => `- tapOn:\n    id: ${id}\n- eraseText: ${n}\n`;
const clean = (id, n) => `- runFlow:\n    file: subflows/clear-field.yaml\n    env:\n      ID: ${id}\n- tapOn:\n    id: ${id}\n    point: "95%,50%"\n- eraseText: ${n}\n`;
const gone = (id) => `- assertNotVisible:\n    id: ${id}\n`;

// each step: [old text, new text, how many times it must be found]. The assertions go in first, anchored on the text as it is now; then every tap-and-erase is replaced.
const typedLab = [`${enter}${gone('upload-lab-suggested')}`, `${enter}${holds('upload-lab', '${EDITED_LAB}')}${gone('upload-lab-suggested')}`, 1];
const plan = [
  ['STORY-011-metadata-confirm', [
    typedLab,
    [`${enter}${gone('upload-doctor-suggested')}`, `${enter}${holds('upload-doctor', '${EDITED_DOCTOR}')}${gone('upload-doctor-suggested')}`, 1],
    [`${enter}${gone('upload-date-suggested')}`, `${enter}${holds('upload-date', '${EDITED_DATE}')}${gone('upload-date-suggested')}`, 1],
    [erase('upload-lab', 100), clean('upload-lab', 100), 1],
    [erase('upload-doctor', 100), clean('upload-doctor', 100), 1],
    [erase('upload-date', 20), clean('upload-date', 20), 1],
  ]],
  ['STORY-011-metadata-cancel', [
    typedLab,
    [erase('upload-lab', 100), clean('upload-lab', 100), 1],
  ]],
  ['STORY-011-date-error', [
    [`- inputText: "31 2 2019"\n${enter}`, `- inputText: "31 2 2019"\n${enter}${holds('upload-date', '"31 2 2019"')}`, 1],
    [`- inputText: "28 2 2019"\n${enter}`, `- inputText: "28 2 2019"\n${enter}${holds('upload-date', '"28 2 2019"')}`, 1],
    [`- eraseText: 20\n${enter}`, `- eraseText: 20\n${enter}${noDigits}`, 1],
    [erase('upload-date', 20), clean('upload-date', 20), 3],
  ]],
  ['STORY-011-font-scale', [
    // this flow already asserts the exact text after each edit
    [erase('upload-lab', 100), clean('upload-lab', 100), 1],
    [erase('upload-doctor', 100), clean('upload-doctor', 100), 1],
  ]],
];

const problems = [];
const out = [];
if (!existsSync(resolve(root, 'e2e/mobile/subflows/clear-field.yaml'))) problems.push('e2e/mobile/subflows/clear-field.yaml is missing');
for (const [name, steps] of plan) {
  const file = `e2e/mobile/${name}.yaml`;
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu, want] of steps) {
    const n = text.split(old).length - 1;
    if (n !== want) { problems.push(`${file}: expected ${want} of ${JSON.stringify(old)}, found ${n}`); break; }
    text = text.split(old).join(neu);
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
