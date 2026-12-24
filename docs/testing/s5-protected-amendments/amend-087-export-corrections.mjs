#!/usr/bin/env node
// Amendment to ONE PROTECTED check (qa, 24 Dec 2026; the check gets stricter): scripts/ci/check-saved-export.sh only saw that corrections.json was in the archive. With the expected list as its
// argument it now also checks the entries (STORY-087 AC10) and the README line. run-maestro.sh already passes the list; until this is applied the argument is ignored.
//   node docs/testing/s5-protected-amendments/amend-087-export-corrections.mjs --check
//   node docs/testing/s5-protected-amendments/amend-087-export-corrections.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'scripts/ci/check-saved-export.sh';
const path = resolve(import.meta.dirname, '../../..', file);
const EDITS = [
  ['#   check-saved-export.sh          check, then remove the folder\n', '#   check-saved-export.sh [expected-corrections.json]   check, then remove the folder; with a file, corrections.json must hold exactly those entries (STORY-087 AC10)\n'],
  ['echo "STORY-087 AC3: saved ${found} (${size} bytes)"\n', `if [ -n "\${1:-}" ]; then
  if ! unzip -p "\${tmp}/export.zip" README.txt | grep -q '^- corrections.json: every correction of your results'; then echo "::error title=STORY-087 AC10::README.txt does not explain corrections.json"; exit 1; fi
  unzip -p "\${tmp}/export.zip" corrections.json > "\${tmp}/corrections.json"
  node "$(dirname "\${BASH_SOURCE[0]}")/assert-export-corrections.mjs" "$1" "\${tmp}/corrections.json"
fi
echo "STORY-087 AC3: saved \${found} (\${size} bytes)"
`],
];

let text = readFileSync(path, 'utf8');
for (const [from, to] of EDITS) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(from)} exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
