// S5-A5 merge gate 3 (ADR-010 status line, D3, D4 and D4a): the CI-emulator smoke test, and pdf-lib on Hermes H1 and H2 (hard), H3 to H5 (against thresholds that are PROVISIONAL until the first CI run confirms them).
// Module under test: scripts/ci/check-engines-report.mjs
//   node scripts/ci/check-engines-report.mjs --report <engines-report.json> --expected <web-decisions.json> --thresholds <hermes-thresholds.json> [--allow-provisional]
//   exit 0 or 1; H3 and H4 must be CONFIRMED in the thresholds file (by, on, firstRun) unless --allow-provisional is given (local runs and the very first CI run); every failure is printed, labelled with its gate (smoke, H1, H2, H3, H4, H5); the output always says whether the numbers come from an "emulator".
// The report is written by the app's engine self-test on the emulator (release build, Hermes), pulled by CI. `expected` is what the WEB code decides for the same fixtures (written in Node by the same CI job).
//   report   = { runtime: { engine, build, device, abi }, smoke: [{ abi, serviceStarted, isolated, pageCount, firstPageText, rasterised, freshProcessPerCall }], h1: { loaded, error, missingGlobals: string[], shims: string[] },
//               fixtures: [{ name, decision: 'accept'|'refuse', reason, pageCount, pageKeys: string[], forbiddenNames: string[], canaryPresent }],
//               timing: { fivePageMs, twoHundredPageMs, capFiresMs, longestJsBlockMs, anr }, memory: { capFilePssIncreaseMb, oom, lowMemoryKill }, caps: [{ name, refused, ms, appAlive, stored }] }
//   expected = { fixtures: { <name>: { decision, reason?, pageCount?, pageKeys? } } }
//   thresholds = { confirmed: { h3: boolean, h4: boolean, by?, on?, firstRun? }, allowedShims: string[], h3: { fivePageMs, twoHundredPageMs }, h4: { maxPssIncreaseMb }, h5: { maxMs } }
// Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const KEYS = ['Type', 'Parent', 'MediaBox', 'Resources', 'Contents'];
// STORY-126: Android's picture code with a good, a damaged and a cancelled picture (its own cases are in check-pictures.test.mjs)
const SCAN = { answer: 'ok', notOptimised: false, pageCount: 1, bytesBefore: 1480000, bytesAfter: 620000, ms: 2500, pictureMs: [900], longestJsBlockMs: 300, look: null, pictures: [{ grey: true, width: 2479, height: 3508, bytes: 1479000, toWidth: 2066, toHeight: 2924, toBytes: 619000, jpeg: true, same: false }] };
const PICTURES = {
  good: { ...SCAN, look: { isolated: true, colourSpread: 0, tileShift: 1.2 } }, secondPass: 'nothing_to_shrink', goodAfterDamaged: SCAN, slow: { ...SCAN, pictureMs: [2000] }, goodAfterCancelled: SCAN,
  damaged: { ...SCAN, pageCount: 2, pictureMs: [900, 800], pictures: [{ ...SCAN.pictures[0], same: true }, { ...SCAN.pictures[0], grey: false }] },
  cancelled: { answer: 'timeout', picture: 'timeout', pictureStarted: true, finishedFirst: false, cancelledAfterMs: 800, answerMs: 60, longestJsBlockMs: 200 },
  processes: { looksWhileCancelling: 9, serviceSeenWhileCancelling: 5, filesWhileCancelling: 1, looksAfterCancel: 14, serviceLeftAfterCancel: 0, filesLeftAfterCancel: 0, serviceLingeredMs: 90, names: ['dev.fhr.app'], processes: 20, peakMb: { good: 120, slow: 190 } },
};
const good = () => ({
  report: {
    pictures: structuredClone(PICTURES),
    runtime: { engine: 'hermes', build: 'release', device: 'emulator', abi: 'x86_64' },
    smoke: [{ abi: 'x86_64', serviceStarted: true, isolated: true, pageCount: 3, firstPageText: true, rasterised: true, freshProcessPerCall: true }],
    h1: { loaded: true, error: null, missingGlobals: [], shims: [] },
    fixtures: [
      { name: 'clean-3', decision: 'accept', reason: null, pageCount: 3, pageKeys: KEYS, forbiddenNames: [], canaryPresent: false },
      { name: 'hostile-e1', decision: 'accept', reason: null, pageCount: 2, pageKeys: KEYS, forbiddenNames: [], canaryPresent: false },
      { name: 'encrypted', decision: 'refuse', reason: 'encrypted', pageCount: 0, pageKeys: [], forbiddenNames: [], canaryPresent: false },
      { name: 'flate-bomb', decision: 'refuse', reason: 'too_large', pageCount: 0, pageKeys: [], forbiddenNames: [], canaryPresent: false },
    ],
    timing: { fivePageMs: 4000, twoHundredPageMs: 30000, capFiresMs: 50000, longestJsBlockMs: 900, anr: false },
    memory: { capFilePssIncreaseMb: 200, capFilePssRunsMb: [180, 200, 220], oom: false, lowMemoryKill: false },
    caps: [{ name: 'flate-bomb', refused: true, ms: 3000, appAlive: true, stored: false }, { name: 'many-objects', refused: true, ms: 4000, appAlive: true, stored: false }],
  },
  expected: { fixtures: { 'clean-3': { decision: 'accept', pageCount: 3, pageKeys: KEYS }, 'hostile-e1': { decision: 'accept', pageCount: 2, pageKeys: KEYS }, encrypted: { decision: 'refuse', reason: 'encrypted' }, 'flate-bomb': { decision: 'refuse', reason: 'too_large' } } },
  thresholds: { confirmed: { h3: true, h4: true, by: 'qa-lead', on: '2026-12-22', firstRun: 'ci-run-1' }, allowedShims: [], h3: { fivePageMs: 10000, twoHundredPageMs: 60000 }, h4: { maxPssIncreaseMb: 400 }, h5: { maxMs: 60000 } },
});
// every fixture and cap case carries its own longest JS-thread block, and the thresholds carry the bound (amend-a5-js-block-reasons)
const withBlocks = (d) => { for (const x of d.report.fixtures) x.longestJsBlockMs = 300; for (const c of d.report.caps) c.longestJsBlockMs = 1200; d.thresholds.h3.maxJsBlockMs = 3000; return d; };
function run(mut, extra = []) {
  const d = withBlocks(good()); mut?.(d); const dir = mkdtempSync(join(tmpdir(), 'eng-')); const f = (n, o) => { const p = join(dir, n); writeFileSync(p, JSON.stringify(o)); return p; };
  return spawnSync('node', ['scripts/ci/check-engines-report.mjs', '--report', f('r.json', d.report), '--expected', f('e.json', d.expected), '--thresholds', f('t.json', d.thresholds), ...extra], { cwd: ROOT, encoding: 'utf8' });
}
const out = (r) => r.stdout + r.stderr;
const fails = (mut, gate, extra) => { const r = run(mut, extra); assert.equal(r.status, 1, out(r)); assert.match(out(r), new RegExp(gate)); return r; };

test('a good report passes, and says the numbers are from an emulator', () => {
  const r = run(); assert.equal(r.status, 0, out(r)); assert.match(out(r), /emulator/i);
});

test('smoke: the isolated service must start on the emulator, report pages and text, and rasterise; no ABI at all is a failure; x86_64 must be among them', () => {
  fails((d) => { d.report.smoke = []; }, 'smoke');
  fails((d) => { d.report.smoke[0].serviceStarted = false; }, 'smoke');
  fails((d) => { d.report.smoke[0].isolated = false; }, 'smoke');
  fails((d) => { d.report.smoke[0].pageCount = 0; }, 'smoke');
  fails((d) => { d.report.smoke[0].firstPageText = false; }, 'smoke');
  fails((d) => { d.report.smoke[0].rasterised = false; }, 'smoke');
  // ADR-010 D3.2: one process per call. The key is required and must be exactly true.
  fails((d) => { delete d.report.smoke[0].freshProcessPerCall; }, 'smoke');
  for (const bad of [false, 'true', 1, null, 0, {}]) fails((d) => { d.report.smoke[0].freshProcessPerCall = bad; }, 'smoke');
  fails((d) => { delete d.report.smoke[0].freshProcessPerCall; d.report.smoke.push({ abi: 'arm64-v8a', serviceStarted: true, isolated: true, pageCount: 3, firstPageText: true, rasterised: true, freshProcessPerCall: true }); }, 'smoke'); // every ABI entry, not just one
  fails((d) => { d.report.smoke[0].abi = 'arm64-v8a'; }, 'smoke');
});

test('H1: it must run in Hermes, in the release build, and load pdf-lib; any error, or a missing global that no allowed shim covers, fails', () => {
  fails((d) => { d.report.runtime.engine = 'jsc'; }, 'H1');
  fails((d) => { d.report.runtime.build = 'debug'; }, 'H1');
  fails((d) => { d.report.h1.loaded = false; }, 'H1');
  fails((d) => { d.report.h1.error = 'ReferenceError: TextDecoder is not defined'; }, 'H1');
  fails((d) => { d.report.h1.missingGlobals = ['TextDecoder']; }, 'H1');
  fails((d) => { d.report.h1.missingGlobals = ['TextDecoder']; d.report.h1.shims = ['TextDecoder']; }, 'H1'); // a shim nobody allowed
  const ok = run((d) => { d.report.h1.missingGlobals = ['TextDecoder']; d.report.h1.shims = ['TextDecoder']; d.thresholds.allowedShims = ['TextDecoder']; }); assert.equal(ok.status, 0, out(ok));
});

test('H2: every fixture of the web decisions must be in the report with the same accept or refuse decision; a missing fixture fails', () => {
  fails((d) => { d.report.fixtures = d.report.fixtures.filter((f) => f.name !== 'encrypted'); }, 'H2');
  fails((d) => { d.report.fixtures[2].decision = 'accept'; }, 'H2');
  fails((d) => { d.report.fixtures[0].decision = 'refuse'; d.report.fixtures[0].reason = 'timeout'; }, 'H2');
});

test('H2: an accepted file has the same page count, the same page keys, no forbidden name, and the canary of the removed page absent', () => {
  fails((d) => { d.report.fixtures[1].pageCount = 3; }, 'H2');
  fails((d) => { d.report.fixtures[0].pageKeys = [...KEYS, 'Annots']; }, 'H2');
  fails((d) => { d.report.fixtures[1].forbiddenNames = ['JavaScript']; }, 'H2');
  fails((d) => { d.report.fixtures[1].canaryPresent = true; }, 'H2');
});

test('H2: a refusal must carry the web\'s reason: the same decision with another reason fails (many-objects refused as timeout was the case in the first CI run)', () => {
  const r = fails((d) => { d.report.fixtures[3].reason = 'verification_failed'; }, 'H2'); assert.match(out(r), /flate-bomb/);
  const many = (reason) => (d) => { d.report.fixtures.push({ name: 'many-objects', decision: 'refuse', reason, pageCount: 0, pageKeys: [], forbiddenNames: [], canaryPresent: false, longestJsBlockMs: 300 }); d.expected.fixtures['many-objects'] = { decision: 'refuse', reason: 'too_many_objects' }; };
  assert.match(out(fails(many('timeout'), 'H2')), /many-objects/); assert.equal(run(many('too_many_objects')).status, 0);
});

test('H3: the 5-page and 200-page times stay under the thresholds, the time cap fires before twice the 200-page time, and there was no ANR', () => {
  fails((d) => { d.report.timing.fivePageMs = 10001; }, 'H3');
  fails((d) => { d.report.timing.twoHundredPageMs = 60001; }, 'H3');
  fails((d) => { d.report.timing.capFiresMs = d.report.timing.twoHundredPageMs * 2 + 1; }, 'H3');
  fails((d) => { d.report.timing.anr = true; }, 'H3');
  assert.equal(run((d) => { d.report.timing.fivePageMs = 10000; }).status, 0, 'exactly the limit passes');
});

test('H3: the longest JS-thread block is bounded for the whole run, for every fixture and for every cap case; a missing figure, or no bound, fails (a block of 15.5 s is a frozen app)', () => {
  fails((d) => { d.report.timing.longestJsBlockMs = 3001; }, 'H3');
  fails((d) => { delete d.report.timing.longestJsBlockMs; }, 'H3');
  fails((d) => { d.report.timing.longestJsBlockMs = '900'; }, 'H3');
  fails((d) => { d.report.fixtures[0].longestJsBlockMs = 3001; }, 'H3');
  fails((d) => { delete d.report.fixtures[2].longestJsBlockMs; }, 'H3');
  fails((d) => { d.report.caps[1].longestJsBlockMs = 15499; }, 'H3');
  fails((d) => { delete d.report.caps[0].longestJsBlockMs; }, 'H3');
  fails((d) => { delete d.thresholds.h3.maxJsBlockMs; }, 'H3');
  assert.equal(run((d) => { d.report.timing.longestJsBlockMs = 3000; d.report.caps[1].longestJsBlockMs = 3000; }).status, 0, 'exactly the bound passes');
});

test('H4: no out-of-memory, no low-memory kill, and the PSS increase at the cap-size file within the threshold', () => {
  fails((d) => { d.report.memory.oom = true; }, 'H4');
  fails((d) => { d.report.memory.lowMemoryKill = true; }, 'H4');
  const pss = (...runs) => (d) => { d.report.memory.capFilePssRunsMb = runs; d.report.memory.capFilePssIncreaseMb = [...runs].sort((a, b) => a - b)[1]; };
  fails(pss(401, 401, 401), 'H4');
  fails(pss(100, 401, 900), 'H4'); // the median is what is bounded
  assert.equal(run(pss(100, 400, 900)).status, 0, 'a median of exactly the limit passes, whatever the highest run');
  assert.equal(run(pss(300, 100, 200)).status, 0, 'the runs need not be sorted');
  // the median must be checkable: three numbers, and the figure is their median
  fails((d) => { delete d.report.memory.capFilePssRunsMb; }, 'H4');
  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200]; }, 'H4');
  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200, 300, 400]; }, 'H4');
  fails((d) => { d.report.memory.capFilePssRunsMb = [100, '200', 300]; }, 'H4');
  fails((d) => { d.report.memory.capFilePssRunsMb = [100, 200, 300]; d.report.memory.capFilePssIncreaseMb = 150; }, 'H4');
});

test('H5: every cap case is refused within the time, the app stays alive, and nothing is stored; at least the Flate bomb and a many-objects file are in the report', () => {
  fails((d) => { d.report.caps[0].refused = false; }, 'H5');
  fails((d) => { d.report.caps[0].appAlive = false; }, 'H5');
  fails((d) => { d.report.caps[1].stored = true; }, 'H5');
  fails((d) => { d.report.caps[1].ms = 60001; }, 'H5');
  fails((d) => { d.report.caps = d.report.caps.filter((c) => c.name !== 'flate-bomb'); }, 'H5');
});

test('H3 and H4 are provisional until the first CI run confirms them: unconfirmed thresholds fail the gate (the merge condition), and pass only with --allow-provisional; confirmation names who, when and which run', () => {
  for (const confirmed of [{ h3: false, h4: false }, { h3: true, h4: false, by: 'x', on: '2026-12-22', firstRun: 'r' }, { h3: true, h4: true }, { h3: true, h4: true, by: '', on: '2026-12-22', firstRun: 'r' }, { h3: true, h4: true, by: 'x', on: 'soon', firstRun: 'r' }]) {
    fails((d) => { d.thresholds.confirmed = confirmed; }, 'confirm');
    const r = run((d) => { d.thresholds.confirmed = confirmed; }, ['--allow-provisional']); assert.equal(r.status, 0, out(r)); assert.match(out(r), /provisional/i);
  }
  assert.equal(run(null).status, 0);
});

test('the report and the thresholds carry no health data and no file names of real people: only fixture names, numbers and codes (the output never prints a path)', () => {
  const r = run(); assert.doesNotMatch(out(r), /\/home\/|\/tmp\//);
});

test('bad input: missing arguments, a file that is not JSON, or a report without a section all exit 1', () => {
  assert.equal(spawnSync('node', ['scripts/ci/check-engines-report.mjs'], { cwd: ROOT }).status, 1);
  for (const section of ['smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps', 'pictures']) assert.equal(run((d) => { delete d.report[section]; }).status, 1, section);
});
