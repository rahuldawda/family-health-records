#!/usr/bin/env node
// A FALSE ALARM in one PROTECTED check script (STORY-087 AC3, AC10; 26 Dec 2026; fast path: every check stays, with the same words and patterns).
//   scripts/ci/check-saved-export.sh read the list of names with `unzip -Z1 ... | grep -q`. grep leaves at the first match, unzip still has names to write (missing.json and README.txt come after corrections.json),
//   is stopped by SIGPIPE (141), and with `pipefail` the script then says "the archive has no corrections.json" about an archive that has it. Nightly 51862676138, job 160347620194: 3781 bytes, the size of the same
//   archive in the green runs before it. Measured with made-up names on a busy machine: 189 of 9934 false with the pipe, 0 of 3059 with the list read first.
//   Now unzip finishes first and grep reads what it wrote. The same for the line of README.txt.
//
//   node docs/testing/s5-protected-amendments/amend-s087-saved-export-pipe.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s087-saved-export-pipe.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../../..');

export const EDITS = {
  'scripts/ci/check-saved-export.sh': [
    [
      `if ! unzip -Z1 "\${tmp}/export.zip" | grep -qi 'readme'; then`,
      `# unzip finishes before grep reads: piped into \`grep -q\`, unzip is cut off at the first match, and pipefail calls that "not found" (job 160347620194)
names="$(unzip -Z1 "\${tmp}/export.zip")"
if ! grep -qi 'readme' <<< "\${names}"; then`,
    ],
    [
      `if ! unzip -Z1 "\${tmp}/export.zip" | grep -qx 'corrections.json'; then`,
      `if ! grep -qx 'corrections.json' <<< "\${names}"; then`,
    ],
    [
      `  if ! unzip -p "\${tmp}/export.zip" README.txt | grep -q '^- corrections.json: every correction of your results'; then`,
      `  readme="$(unzip -p "\${tmp}/export.zip" README.txt)"
  if ! grep -q '^- corrections.json: every correction of your results' <<< "\${readme}"; then`,
    ],
  ],
};

/** The new text of each file; throws on the first old text not found exactly once. */
export function amended(root = ROOT) {
  return Object.fromEntries(Object.entries(EDITS).map(([file, edits]) => {
    let text = readFileSync(resolve(root, file), 'utf8');
    for (const [from, to] of edits) {
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${file}: expected the old text exactly once, found ${n}: ${from.slice(0, 60)}`);
      text = text.replace(from, () => to);
    }
    return [file, text];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files;
  try { files = amended(); } catch (e) { process.stderr.write(`${e.message}\nNothing was changed.\n`); process.exit(1); }
  if (process.argv.includes('--check')) { process.stdout.write(`ok: ${Object.values(EDITS).flat().length} old texts, each found exactly once\n`); process.exit(0); }
  for (const [file, text] of Object.entries(files)) { writeFileSync(resolve(ROOT, file), text); process.stdout.write(`amended ${file}\n`); }
}
