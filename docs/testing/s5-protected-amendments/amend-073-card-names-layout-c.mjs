// Amendment (qa-lead): e2e/web/STORY-073-card-names.spec.ts, the name size under layout C.
// The test held both looks to the Calm body size (22 px). No criterion promises that in Standard: docs/design/tokens.md 5.2 gives a
// card's name type.title, 20 px in Standard (type.calm.title, 26, in Calm). Standard is tied to its token exactly; Calm is unchanged.
//   node docs/testing/s5-protected-amendments/amend-073-card-names-layout-c.mjs --check   (says whether it applies)
//   ... --try   (writes an amended copy, *.amend-try.spec.ts, beside the spec: run it, then delete it)
//   ...         (applies)
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'e2e/web/STORY-073-card-names.spec.ts';
const edits = [
  [
    `      // never below the Calm body size (22 px at 100% text); 16 px is one rem at 100%
      expect(out.size).toBeGreaterThanOrEqual(22 / 16);
`,
    `      // 16 px is one rem at 100% text. Calm: never below the Calm body size (22 px). Standard: type.title, 20 px (tokens.md 5.2)
      if (look === 'calm') expect(out.size).toBeGreaterThanOrEqual(22 / 16);
      else expect(out.size).toBeCloseTo(20 / 16, 3);
`,
  ],
  [
    'A word is split only when it is wider than the card even at the Calm body size.\n',
    'A word is split only when it is wider than the card at the size it is drawn.\n',
  ],
];

let text = readFileSync(file, 'utf8');
for (const [from, to] of edits) {
  const found = text.split(from).length - 1;
  if (found !== 1) {
    process.stderr.write(`${file}: expected 1 of ${JSON.stringify(from.slice(0, 60))}, found ${found}. Nothing was changed.\n`);
    process.exit(1);
  }
  text = text.replace(from, () => to);
}
if (process.argv.includes('--check')) process.stdout.write('OK: the amendment applies. Nothing was changed.\n');
else {
  const out = process.argv.includes('--try') ? file.replace('.spec.ts', '.amend-try.spec.ts') : file;
  writeFileSync(out, text);
  process.stdout.write(`Wrote ${out}\n`);
}
