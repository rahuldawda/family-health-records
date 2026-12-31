#!/usr/bin/env node
// Amendment for STORY-087's check of the saved archive (team lead; a changed assertion, so it needs the qa-lead). The Android app now puts the time behind the day in the file's name,
// so that two exports of one day have different names: family-health-records-mine-<day>-<hhmmss>.zip. The check asks for exactly that; a name without the time no longer passes. Where the file must be, that there
// is only one, and everything about its contents stay as they are. The stand-in file name of the script's own test changes with it,
// and two tests are new: a name without the time (or with a wrong one) fails, and so does a second archive (qa-lead, 31 Dec 2026).
//
//   node docs/testing/s5-protected-amendments/amend-saved-export-name-time.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-saved-export-name-time.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const TEST = 'scripts/ci/check-saved-export.test.mjs';
const LAST = "  assert.notEqual(run({ corrections: '[{\"code\":\"X\"}]' }).status, 0);\n});\n";
const NEW_TESTS = `
test('STORY-087 saved export: a file name that is not <day>-<hhmmss> fails', () => {
  for (const end of ['', '-1542', '-1542071', '-154207 (1)']) {
    const r = run({ found: SAVED.replace('-154207', end) });
    assert.equal(r.status, 1, end);
    assert.match(r.out, /expected one archive, in the picked folder; found:/);
  }
});

test('STORY-087 saved export: a second archive fails, also with a good name', () => {
  const r = run({ found: [SAVED, SAVED.replace('154207', '154208')].join('\\n') });
  assert.equal(r.status, 1);
  assert.match(r.out, /expected one archive, in the picked folder; found:/);
});
`;

const EDITS = [
  ['scripts/ci/check-saved-export.sh', 'family-health-records-mine-<day>.zip under', 'family-health-records-mine-<day>-<hhmmss>.zip under'],
  ['scripts/ci/check-saved-export.sh', 'mine-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.zip$', 'mine-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{6}\\.zip$'],
  [TEST, "const README = ['Your data'", "const SAVED = '/sdcard/Download/fhr-export-1/family-health-records-mine-2026-12-26-154207.zip';\nconst README = ['Your data'"],
  [TEST, "corrections = '[]' } = {}) {", "corrections = '[]', found = SAVED } = {}) {"],
  [TEST, 'echo /sdcard/Download/fhr-export-1/family-health-records-mine-2026-12-26.zip ;;', 'echo "${found}" ;;'],
  [TEST, LAST, LAST + NEW_TESTS],
];

const texts = new Map();
const changed = new Set();
for (const [file, from, to] of EDITS) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  if (text.includes(to)) continue;
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found it ${found} times: ${from}\n`); process.exit(1); }
  texts.set(file, text.replace(from, () => to));
  changed.add(file);
}
if (changed.size === 0) { process.stdout.write('already applied\n'); process.exit(0); }
for (const file of changed) {
  if (!check) writeFileSync(resolve(root, file), texts.get(file));
  process.stdout.write(`${check ? 'would change' : 'changed'} ${file}\n`);
}
