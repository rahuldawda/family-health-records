#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-095), QA fast path: test data only (24 Dec 2026).
// check:apk now reads the link schemes from the manifest and fails when it can't. The test's fake aapt2 answered every command with the badging text; it now answers `dump xmltree` with a small made-up manifest
// that declares our scheme. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-095-apk-manifest-fake.mjs --check
//   node docs/testing/s5-protected-amendments/amend-095-apk-manifest-fake.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'apps/mobile/test/STORY-095.check-target-sdk.test.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const check = process.argv.includes('--check');
const edits = [
  [`    writeFileSync(join(root, 'badging.txt'), output);\n`, `    writeFileSync(join(root, 'badging.txt'), output);
    writeFileSync(join(root, 'manifest.txt'), [
      'E: manifest (line=1)', '  E: application (line=2)', '    E: activity (line=3)', '      E: intent-filter (line=4)', '        E: data (line=5)',
      '          A: http://schemas.android.com/apk/res/android:scheme(0x01010027)="fhr" (Raw: "fhr")', '',
    ].join('\\n'));
`],
  [`>> "\${root}/calls.log"\\ncat "\${root}/badging.txt"\\nexit`, `>> "\${root}/calls.log"\\nif [ "$2" = xmltree ]; then cat "\${root}/manifest.txt"; else cat "\${root}/badging.txt"; fi\\nexit`],
];

let text = readFileSync(path, 'utf8');
for (const [from, to] of edits) {
  if (text.split(from).length !== 2 || text.includes(to)) { process.stderr.write(`${file}: the text to change is not there exactly once. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (check) { process.stdout.write('ok: both places are found, neither is amended\n'); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
