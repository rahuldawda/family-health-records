#!/usr/bin/env node
// Amendment to THREE of the qa-lead's tests (STORY-124; docproc, 1 Jan 2027). NOT APPLIED. The qa-lead agreed on 1 Jan 2027 with two additions, both in; the team lead applies it.
// The team lead's rule of 1 Jan 2027: in a digital PDF a look-alike test is accepted when its whole listed name, its own unit and a value inside two limits printed on the same line agree. The first
// two tests used urea nitrogen with such a row as the example of a look-alike that waits.
//   1. STORY-108.urea-tgl-lift, condition 4: the four names of urea nitrogen with the range 8 - 20 are accepted. What the condition is for stays and is now asserted: with a range of UREA (17 - 43, 15 - 40, 10 - 50, 10 - 33),
//      with no range, and with a value outside the range they wait.
//   2. STORY-108.range-scale, control rc27 (urea nitrogen 14 mg/dL, range 6 - 24): the routing expected in the fixture and its generator is "auto_accepted". Value, limits and status do not change.
//      Beside it stands the new fixture rs35 (18 mg/dL, range 15 - 40), which waits with no limits; it is already in the branch.
//   3. STORY-108.saved-screen (web and Android), "a waiting value with no number": test data only. Its row was CRP "<0.5", which the chart does draw (as a bound); the case held because CRP was an unknown
//      test until the dictionary of STORY-123. The result is now the word "Trace", which has no number. The assertions do not change.
// Without it 8 tests are red (the 3 of point 3 are red on feat/more-tests too). STORY-013.auto-accept-floor needs these rows: 124 of 163 with them, 121 without.
//
//   node docs/testing/s5-protected-amendments/amend-s124-certain-rows.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s124-certain-rows.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const UREA = 'packages/core/test/STORY-108.urea-tgl-lift.test.ts';
const edits = [
  [
    UREA,
    `  it.each(['BUN', 'Urea nitrogen', 'Blood urea nitrogen', 'Blood Urea Nitrogen (BUN)'])('STORY-108 condition 4: "%s" stays held', async (name) => { await held(name, '17.8', 'mg/dL', '8 - 20'); });`,
    `  it.each(['BUN', 'Urea nitrogen', 'Blood urea nitrogen', 'Blood Urea Nitrogen (BUN)'])('STORY-108 STORY-124 condition 4: "%s" is accepted inside its own two limits, and waits with a range of urea, outside its range or without one', async (name) => {
    expect(await status(name, '17.8', 'mg/dL', '8 - 20')).toEqual(['auto_accepted']);
    for (const range of ['17 - 43', '15 - 40', '10 - 50', '10 - 33']) await held(name, '30', 'mg/dL', range);
    await held(name, '24', 'mg/dL', '8 - 20');
    await held(name, '17.8', 'mg/dL');
  });`,
  ],
  ['packages/core/test/helpers/saved-screen-job.ts', "'no number': ['C-Reactive Protein', '<0.5', 'mg/L', '0 - 5']", "'no number': ['C-Reactive Protein', 'Trace', 'mg/L', '0 - 5']"],
  ['packages/core/test/helpers/saved-screen-job.ts', 'an unknown test, a bound ("<0.5") or no unit', 'an unknown test, a result in words or no unit'],
  ['fixtures/generator/range-scale.mjs', "'mg/dL', '6 - 24', 'BUN', [6, 24], 'in_range', 'pending')", "'mg/dL', '6 - 24', 'BUN', [6, 24], 'in_range', 'auto_accepted')"],
  ['fixtures/range-scale/rc27-bun-same-scale/expected.json', '"routing": "pending"', '"routing": "auto_accepted"'],
];

const texts = new Map();
let bad = false;
for (const [file, from, to] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.replace(from, () => to));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once, in ${texts.size} files\n`); process.exit(0); }
for (const [file, src] of texts) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
