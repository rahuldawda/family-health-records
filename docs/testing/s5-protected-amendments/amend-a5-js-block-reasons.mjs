#!/usr/bin/env node
// Amendment to the PROTECTED engines-report test and to the checker (qa-lead, 21 Dec 2026), from the first CI-emulator run of #74 (run 50741969596): a block of the JS thread of 15.5 s is a frozen app to an older user,
// and a many-objects file was refused as `timeout` on Android where the web says `too_many_objects`. Two changes, both in scripts/ci/check-engines-report.mjs and its test:
//  1. A bound on the longest JS-thread block, for every fixture and every cap case (report entries carry `longestJsBlockMs`) and for the whole run (`timing.longestJsBlockMs`): at most `thresholds.h3.maxJsBlockMs`
//     (3000 ms in hermes-thresholds.json). Missing, not a number, over the bound, or no bound in the thresholds: gate H3 fails. Reason: a thread that does not answer for longer is a frozen app (touches are dropped); the
//     emulator is faster than a low-end phone, and Android calls an app not responding after 5 s without an answer to an input (re-check on developer.android.com before relying on it).
//  2. The REASON of a refusal must be the web's (the protected test "a different REASON ... is not a failure" is turned round: it now fails gate H2). Only many-objects differed in the run.
//
//   node docs/testing/s5-protected-amendments/amend-a5-js-block-reasons.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-js-block-reasons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'scripts/ci/check-engines-report.mjs', edits: [
    ["    if (want.decision === 'refuse' && want.reason !== undefined && got.reason !== want.reason) notes.push(`note: fixture ${name} is refused as ${got.reason} here and ${want.reason} on the web (only the decision must agree)`);\n",
     "    if (want.decision === 'refuse' && want.reason !== undefined && got.reason !== want.reason) { f('H2', `fixture ${name}: refused as ${got.reason} here and ${want.reason} on the web (the reason must be the web's)`); continue; }\n"],
    ["  if (t.anr !== false) f('H3', 'an ANR or a watchdog kill happened, or was not recorded');\n",
     "  if (t.anr !== false) f('H3', 'an ANR or a watchdog kill happened, or was not recorded');\n"
     + "  const maxBlock = thr.h3?.maxJsBlockMs;\n"
     + "  if (!num(maxBlock)) f('H3', 'no longest JS-thread block limit (h3.maxJsBlockMs) in the thresholds');\n"
     + "  else {\n"
     + "    const tooLong = (v) => !num(v) || v > maxBlock;\n"
     + "    if (tooLong(t.longestJsBlockMs)) f('H3', `longest JS-thread block ${t.longestJsBlockMs} ms in the run, limit ${maxBlock} ms (emulator): the app looks frozen`);\n"
     + "    for (const x of report.fixtures ?? []) if (tooLong(x.longestJsBlockMs)) f('H3', `fixture ${x.name}: longest JS-thread block ${x.longestJsBlockMs} ms, limit ${maxBlock} ms (emulator): the app looks frozen`);\n"
     + "    for (const c of Array.isArray(report.caps) ? report.caps : []) if (tooLong(c.longestJsBlockMs)) f('H3', `cap case ${c.name}: longest JS-thread block ${c.longestJsBlockMs} ms, limit ${maxBlock} ms (emulator): the app looks frozen`);\n"
     + "  }\n"],
  ] },
  { file: 'scripts/ci/check-engines-report.test.mjs', edits: [
    ["function run(mut, extra = []) {\n  const d = good(); mut?.(d);",
     "// every fixture and cap case carries its own longest JS-thread block, and the thresholds carry the bound (amend-a5-js-block-reasons)\n"
     + "const withBlocks = (d) => { for (const x of d.report.fixtures) x.longestJsBlockMs = 300; for (const c of d.report.caps) c.longestJsBlockMs = 1200; d.thresholds.h3.maxJsBlockMs = 3000; return d; };\n"
     + "function run(mut, extra = []) {\n  const d = withBlocks(good()); mut?.(d);"],
    ["test('H2: a different REASON for the same refusal is not a failure (only the decision is), but it is printed', () => {\n  const r = run((d) => { d.report.fixtures[3].reason = 'verification_failed'; }); assert.equal(r.status, 0, out(r)); assert.match(out(r), /flate-bomb/);\n});\n",
     "test('H2: a refusal must carry the web\\'s reason: the same decision with another reason fails (many-objects refused as timeout was the case in the first CI run)', () => {\n"
     + "  const r = fails((d) => { d.report.fixtures[3].reason = 'verification_failed'; }, 'H2'); assert.match(out(r), /flate-bomb/);\n"
     + "  const many = (reason) => (d) => { d.report.fixtures.push({ name: 'many-objects', decision: 'refuse', reason, pageCount: 0, pageKeys: [], forbiddenNames: [], canaryPresent: false, longestJsBlockMs: 300 }); d.expected.fixtures['many-objects'] = { decision: 'refuse', reason: 'too_many_objects' }; };\n"
     + "  assert.match(out(fails(many('timeout'), 'H2')), /many-objects/); assert.equal(run(many('too_many_objects')).status, 0);\n"
     + "});\n"],
    ["test('H4: no out-of-memory,",
     "test('H3: the longest JS-thread block is bounded for the whole run, for every fixture and for every cap case; a missing figure, or no bound, fails (a block of 15.5 s is a frozen app)', () => {\n"
     + "  fails((d) => { d.report.timing.longestJsBlockMs = 3001; }, 'H3');\n"
     + "  fails((d) => { delete d.report.timing.longestJsBlockMs; }, 'H3');\n"
     + "  fails((d) => { d.report.timing.longestJsBlockMs = '900'; }, 'H3');\n"
     + "  fails((d) => { d.report.fixtures[0].longestJsBlockMs = 3001; }, 'H3');\n"
     + "  fails((d) => { delete d.report.fixtures[2].longestJsBlockMs; }, 'H3');\n"
     + "  fails((d) => { d.report.caps[1].longestJsBlockMs = 15499; }, 'H3');\n"
     + "  fails((d) => { delete d.report.caps[0].longestJsBlockMs; }, 'H3');\n"
     + "  fails((d) => { delete d.thresholds.h3.maxJsBlockMs; }, 'H3');\n"
     + "  assert.equal(run((d) => { d.report.timing.longestJsBlockMs = 3000; d.report.caps[1].longestJsBlockMs = 3000; }).status, 0, 'exactly the bound passes');\n"
     + "});\n\n"
     + "test('H4: no out-of-memory,"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
