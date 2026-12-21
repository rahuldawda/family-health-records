#!/usr/bin/env node
// Amendment to the PROTECTED engines-report test and to the checker (qa-lead, 21 Dec 2026), #74 at 6a3a56b: the self-test now reports the PSS increase of the cap-size file as the MEDIAN of three settled runs
// (`memory.capFilePssIncreaseMb`) with the three runs in `memory.capFilePssRunsMb`, because single runs swung from +58 to +322 MB. The gate keeps reading `capFilePssIncreaseMb` against the limit, but a median that
// nobody can check is only a number typed into a file, so the checker now also requires the three runs: exactly three numbers, and the reported figure equal to their median. Missing, not three, not numbers, or a
// figure that is not the median: gate H4 fails. (No limit on the highest single run: bounding the median is the point of taking it.) The two old PSS cases are rewritten to set the runs with the figure.
//
//   node docs/testing/s5-protected-amendments/amend-a5-pss-median.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-pss-median.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'scripts/ci/check-engines-report.mjs', edits: [
    ["  const caps = Array.isArray(report.caps) ? report.caps : [];\n",
     "  const runs = m.capFilePssRunsMb;\n"
     + "  if (!Array.isArray(runs) || runs.length !== 3 || !runs.every(num)) f('H4', 'the three settled PSS runs (memory.capFilePssRunsMb) are missing, not three, or not numbers');\n"
     + "  else if (m.capFilePssIncreaseMb !== [...runs].sort((a, b) => a - b)[1]) f('H4', `the reported PSS increase ${m.capFilePssIncreaseMb} MB is not the median of its three runs (${runs.join(', ')} MB)`);\n"
     + "  const caps = Array.isArray(report.caps) ? report.caps : [];\n"],
  ] },
  { file: 'scripts/ci/check-engines-report.test.mjs', edits: [
    ["    memory: { capFilePssIncreaseMb: 200, oom: false, lowMemoryKill: false },", "    memory: { capFilePssIncreaseMb: 200, capFilePssRunsMb: [180, 200, 220], oom: false, lowMemoryKill: false },"],
    ["  fails((d) => { d.report.memory.capFilePssIncreaseMb = 401; }, 'H4');\n  assert.equal(run((d) => { d.report.memory.capFilePssIncreaseMb = 400; }).status, 0);\n",
     "  const pss = (...runs) => (d) => { d.report.memory.capFilePssRunsMb = runs; d.report.memory.capFilePssIncreaseMb = [...runs].sort((a, b) => a - b)[1]; };\n"
     + "  fails(pss(401, 401, 401), 'H4');\n"
     + "  fails(pss(100, 401, 900), 'H4'); // the median is what is bounded\n"
     + "  assert.equal(run(pss(100, 400, 900)).status, 0, 'a median of exactly the limit passes, whatever the highest run');\n"
     + "  assert.equal(run(pss(300, 100, 200)).status, 0, 'the runs need not be sorted');\n"
     + "  // the median must be checkable: three numbers, and the figure is their median\n"
     + "  fails((d) => { delete d.report.memory.capFilePssRunsMb; }, 'H4');\n"
     + "  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200]; }, 'H4');\n"
     + "  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200, 300, 400]; }, 'H4');\n"
     + "  fails((d) => { d.report.memory.capFilePssRunsMb = [100, '200', 300]; }, 'H4');\n"
     + "  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200, 300]; d.report.memory.capFilePssIncreaseMb = 150; }, 'H4');\n"],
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
