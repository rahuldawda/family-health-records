#!/usr/bin/env node
// Amendment for STORY-007 AC7 under OD-041 (only blank pages are removed): the app's removed-pages sentences now say "blank page(s)", not "blank or graph page(s)". A changed assertion: the qa-lead decides.
// What changes: the expected sentence in two i18n key tests, the web optimise spec (AC7) and the Maestro flow STORY-007-page-removal. Counts, ids and steps are unchanged; no test is removed or loosened.
// Not covered: AC7 asks for a fixture with TWO blank pages; the flow still uses fx18, which has one (no fixture with two exists yet).
//
//   node docs/testing/s5-protected-amendments/amend-007-blank-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-blank-words.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const WEB_KEYS = 'packages/i18n/test/STORY-006.upload-keys.test.ts';
const PHONE_KEYS = 'packages/i18n/test/STORY-001.upload-android-keys.test.ts';
const SPEC = 'e2e/web/STORY-006-optimise.spec.ts';
const FLOW = 'e2e/mobile/STORY-007-page-removal.yaml';

const edits = [
  [WEB_KEYS, String.raw`"2 pages removed (blank or graph pages)" and one page the singular`, String.raw`"2 pages removed (blank pages)" and one page the singular`],
  [WEB_KEYS, "toBe('2 pages removed (blank or graph pages).')", "toBe('2 pages removed (blank pages).')"],
  [PHONE_KEYS, "toBe('2 pages removed (blank or graph pages).')", "toBe('2 pages removed (blank pages).')"],
  [SPEC, 'the note "N pages removed (blank or graph pages)" and the kept pages', 'the note "N pages removed (blank pages)" and the kept pages'],
  [SPEC, String.raw`/\d+ pages? removed \(a? ?blank or graph pages?\)/`, String.raw`/\d+ pages? removed \((a )?blank pages?\)/`],
  [FLOW, 'shows "1 page removed (a blank or graph page)." before saving', 'shows "1 page removed (a blank page)." before saving'],
  [FLOW, String.raw`page removed \\(a blank or graph page\\)\\.`, String.raw`page removed \\(a blank page\\)\\.`],
];

const texts = new Map();
let failed = false;
for (const [file, old, next] of edits) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: an old text occurs ${n} times, not once: ${JSON.stringify(old.slice(0, 60))}\n`); failed = true; texts.set(file, text); continue; }
  texts.set(file, text.replace(old, () => next));
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of texts) {
  if (!check) writeFileSync(resolve(root, file), text);
  process.stdout.write(`${check ? 'ok' : 'amended'}: ${file}\n`);
}
if (check) process.stdout.write('nothing was changed\n');
