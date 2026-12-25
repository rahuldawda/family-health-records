#!/usr/bin/env node
// Amendment (speed only; the assertions and the 5 s limit are unchanged): the mobile review log-capture test took 5 s or more on a loaded machine
// (TestTimeoutError). One test drew 7 answers x 11 states x 6 screens = 462 renders (1.1 to 3.1 s in full-suite runs, 7.1 s when it failed).
// 1. One test per server answer, each with the same two assertions.
// 2. The codes test draws no screens: it reads only the store's codes.
//
//   node docs/testing/s5-protected-amendments/amend-s096-log-capture-split.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s096-log-capture-split.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');
const FILE = 'apps/mobile/test/STORY-096.review-log-capture.test.tsx';

const ANSWERS = "[{ ok: true }, { ok: false, kind: 'network' }, { ok: false, kind: 'server' }, { ok: false, kind: 'rate_limited' }, { ok: false, kind: 'invalid_value' }, { ok: false, kind: 'invalid_transition' }, { ok: false, kind: 'not_allowed' }] as ServerAnswer[]";
const TITLE = 'STORY-096 AC-3 every screen and state, with failures of every kind, writes nothing to the console (no React warning either)';

/** [old text (once), new text] */
const EDITS = [
  ['async function run(answer: ServerAnswer) {\n', 'async function run(answer: ServerAnswer, screens = true) {\n'],
  ['  const draw = (s: ReviewState) => {\n', '  const draw = (s: ReviewState) => {\n    if (!screens) return [];\n'],
  [
    `  it('${TITLE}', async () => {
    for (const answer of ${ANSWERS}) {
      const r = await run(answer);
      expect(r.pages.length).toBeGreaterThan(30);
      for (const s of r.spies) expect(s, JSON.stringify(answer)).not.toHaveBeenCalled();
    }
  });
`,
    `  it.each((${ANSWERS}).map((a) => [a.ok ? 'saved' : a.kind, a] as const))('${TITLE}: answer %s', async (_name, answer) => {
    const r = await run(answer);
    expect(r.pages.length).toBeGreaterThan(30);
    for (const s of r.spies) expect(s, JSON.stringify(answer)).not.toHaveBeenCalled();
  });
`,
  ],
  ['all.push(...(await run(answer)).codes);', 'all.push(...(await run(answer, false)).codes);'],
];

let text = readFileSync(resolve(root, FILE), 'utf8');
let changed = 0;
for (const [before, after] of EDITS) {
  if (text.includes(after)) continue;
  const found = text.split(before).length - 1;
  if (found !== 1) {
    process.stderr.write(`${FILE}: expected the old text once, found it ${found} times\n`);
    process.exit(1);
  }
  text = text.replace(before, () => after);
  changed++;
}
if (changed === 0) process.stdout.write('already applied\n');
else if (check) process.stdout.write(`would make ${changed} change(s) in 1 file(s)\n`);
else {
  writeFileSync(resolve(root, FILE), text);
  process.stdout.write(`made ${changed} change(s)\n`);
}
