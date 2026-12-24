#!/usr/bin/env node
// Amendment for STORY-014, design section 157 (team lead; waits only, fast path; found by the web QA review of PR #176). The two axe scans of "Check this value" ran while the answers were
// still off (they come on 700 ms after the value and its picture stand still). axe leaves out the contrast of disabled controls, so the answers as people press them went unchecked.
// The scans now start once "Yes" is on. No assertion changes; the check gets stricter.
//
//   node docs/testing/s5-protected-amendments/amend-axe-with-answers-on.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-axe-with-answers-on.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const wait = (indent) => `${indent}await expect(T(page, 'review-yes')).not.toHaveAttribute('aria-disabled', 'true'); // axe leaves out the contrast of a disabled control\n`;
const spec = (old, indent) => ({ file: 'e2e/web/STORY-014-value-review.spec.ts', times: 1, old, put: `${wait(indent)}${old}` });

const CHANGES = [
  spec("      await expectNoAxe(page, `VR-2 ${vp.name} ${mode}`);\n", '      '),
  spec("    const r = await new AxeBuilder({ page }).withTags(['wcag2aa']).analyze();\n    expect(r.violations.map((v) => v.id)).toEqual([]);\n  });\n}\n\ntest('STORY-014 AC-1 Calm: VR-2", '    '),
];

const texts = new Map();
let done = 0;
for (const c of CHANGES) {
  const path = resolve(root, c.file);
  const text = texts.get(path) ?? readFileSync(path, 'utf8');
  if (text.split(c.put).length - 1 === c.times) { done += 1; texts.set(path, text); continue; }
  const found = text.split(c.old).length - 1;
  if (found !== c.times) { process.stderr.write(`${c.file}: expected the old text ${c.times} time(s), found it ${found} times\n`); process.exit(1); }
  texts.set(path, text.split(c.old).join(c.put));
}
if (done === CHANGES.length) { process.stdout.write('already applied\n'); process.exit(0); }
for (const [path, text] of texts) {
  if (!check) writeFileSync(path, text);
  process.stdout.write(`${check ? 'would change' : 'changed'} ${path.slice(root.length + 1)}\n`);
}
