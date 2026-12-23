#!/usr/bin/env node
// Amendment to FOUR PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-A8, fast path (test mechanics only; assertions, values and taps unchanged): STORY-011-metadata-confirm, -metadata-cancel, -date-error and -font-scale
// dismiss the keyboard with `hideKeyboard`, which Maestro does by pressing Back. On the review step hardware Back is Cancel by design (UploadHost.tsx:105-111, docs/design/reviews/s5-a7-android-upload.md:92), so
// when the keyboard is already closed, the Back cancels the upload and goes Home: job 158126962192 (2b8694c), STORY-011-metadata-confirm, after the date was typed: the app had left the review step, and
// `upload-save, enabled` was never found (the launcher was in front). Each `hideKeyboard` becomes `pressKey: Enter`: the single-line fields submit and blur on Enter (React Native's default for a single-line
// TextInput), which closes the keyboard and sets `touched` exactly as the blur from Back did, and an Enter with no keyboard open does nothing. 9 sites: metadata-confirm 3, date-error 3, font-scale 2, metadata-cancel 1.
// (STORY-064 and STORY-065 also use hideKeyboard, on other screens where Back is not Cancel: not touched.)
//
//   node docs/testing/s5-protected-amendments/amend-a8-dismiss-keyboard-without-back.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-dismiss-keyboard-without-back.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const plan = [['STORY-011-metadata-confirm', 3], ['STORY-011-date-error', 3], ['STORY-011-font-scale', 2], ['STORY-011-metadata-cancel', 1]];
const old = '\n- hideKeyboard\n';
const neu = '\n# Enter submits and blurs a single-line field, so the keyboard closes without Back (Back on the review step is Cancel)\n- pressKey: Enter\n';

const problems = [];
const out = [];
for (const [name, want] of plan) {
  const file = `e2e/mobile/${name}.yaml`;
  const text = readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  if (n !== want) { problems.push(`${file}: expected ${want} hideKeyboard step(s), found ${n}`); continue; }
  out.push([file, text.split(old).join(neu)]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every hideKeyboard step is found the expected number of times (9)\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
