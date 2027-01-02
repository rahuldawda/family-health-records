// STORY-126: the gate on Android's picture code (check-pictures.mjs), what it gets from the watcher on the emulator (watch-picture-process.sh, picture-processes.mjs), and that the engine self-test runs them.
// The part of the app is tested in apps/mobile/test/STORY-126.android-picture-check.test.ts. Run: node --test scripts/ci/check-pictures.test.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { checkPictures } from './check-pictures.mjs';
import { summarise } from './picture-processes.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const scan = () => ({ answer: 'ok', notOptimised: false, pageCount: 1, bytesBefore: 1480000, bytesAfter: 620000, ms: 2500, pictureMs: [900], longestJsBlockMs: 300, look: null, pictures: [{ grey: true, width: 2479, height: 3508, bytes: 1479000, toWidth: 2066, toHeight: 2924, toBytes: 619000, jpeg: true, same: false }] });
const good = () => ({
  good: { ...scan(), look: { isolated: true, colourSpread: 0, tileShift: 1.2 } }, secondPass: 'nothing_to_shrink',
  damaged: { ...scan(), pageCount: 2, pictureMs: [900, 800], pictures: [{ ...scan().pictures[0], same: true }, { grey: false, width: 2479, height: 3508, bytes: 600000, toWidth: 2066, toHeight: 2924, toBytes: 200000, jpeg: true, same: false }] },
  goodAfterDamaged: scan(), slow: { ...scan(), pictureMs: [2000] },
  cancelled: { answer: 'timeout', picture: 'timeout', pictureStarted: true, finishedFirst: false, cancelledAfterMs: 800, answerMs: 60, longestJsBlockMs: 200 }, goodAfterCancelled: scan(),
  processes: { looksWhileCancelling: 9, serviceSeenWhileCancelling: 5, filesWhileCancelling: 1, looksAfterCancel: 14, serviceLeftAfterCancel: 0, filesLeftAfterCancel: 0, serviceLingeredMs: 90, names: ['dev.fhr.app'], processes: 20, peakMb: { good: 120, slow: 190 } },
});
const run = (mut) => { const p = good(); mut?.(p); return checkPictures(p, 3000); };
const fails = (mut, says) => { const { fail } = run(mut); assert.ok(fail.some((m) => says.test(m)), `${says} not in: ${fail.join(' | ')}`); };

test('STORY-126 a good report passes, and the log gets the name of the process, its memory and the times', () => {
  const r = run(); assert.deepEqual(r.fail, []); assert.match(r.notes.join('\n'), /dev\.fhr\.app[\s\S]*190 MB for the one at 600 ppi/);
});

test('STORY-126 no part, or a part without a case, fails', () => {
  for (const none of [undefined, null, {}]) assert.ok(checkPictures(none, 3000).fail.length > 5);
  for (const key of Object.keys(good())) assert.ok(run((p) => { delete p[key]; }).fail.length > 0, key);
});

test('STORY-126 good: smaller than half, one page, a JPEG of 250 ppi, grey, the same to look at, and nothing more to do in a second pass', () => {
  for (const name of ['good', 'goodAfterDamaged', 'slow', 'goodAfterCancelled']) {
    for (const bad of [{ answer: 'timeout' }, { answer: 'threw' }, { notOptimised: true }, { pageCount: 2 }, { bytesAfter: 740000 }, { bytesAfter: 0 }, { bytesAfter: undefined }, { pictures: [] }]) assert.ok(run((p) => { Object.assign(p[name], bad); }).fail.length > 0, `${name} ${JSON.stringify(bad)}`);
    for (const bad of [{ same: true }, { jpeg: false }, { toWidth: 2065 }, { toHeight: 2923 }, { toBytes: 1479000 }]) assert.ok(run((p) => { Object.assign(p[name].pictures[0], bad); }).fail.length > 0, `${name} ${JSON.stringify(bad)}`);
  }
  for (const name of ['good', 'goodAfterDamaged', 'slow', 'goodAfterCancelled']) for (const bad of [[], [0], [900, 900], undefined]) fails((p) => { p[name].pictureMs = bad; }, /was not asked for its picture/);
  fails((p) => { p.good.look = null; }, /not drawn/);
  fails((p) => { p.good.look.isolated = false; }, /isolated/);
  for (const bad of [3, undefined, '0']) fails((p) => { p.good.look.colourSpread = bad; }, /has colour/);
  for (const bad of [10.1, undefined]) fails((p) => { p.good.look.tileShift = bad; }, /changed by/);
  for (const bad of ['ok', 'timeout', 'not run']) fails((p) => { p.secondPass = bad; }, /second pass/);
});

test('STORY-126 damaged: old bytes or a proper new picture, the good one beside it smaller, and the file is not given up', () => {
  assert.deepEqual(run((p) => { p.damaged.pictures[0].same = false; }).fail, [], 'drawn again is allowed');
  fails((p) => { Object.assign(p.damaged.pictures[0], { same: false, toWidth: 10 }); }, /neither its old bytes/);
  fails((p) => { p.damaged.pictures[1].same = true; }, /good picture beside it/);
  fails((p) => { p.damaged.pictures.pop(); }, /two pictures/);
  fails((p) => { p.damaged.answer = 'verification_failed'; }, /stopped the whole file/);
  fails((p) => { p.damaged.pageCount = 1; }, /pages/);
  fails((p) => { p.damaged.pictureMs = [900]; }, /not asked for both/);
});

test('STORY-126 cancelled: a run that finished first, never started, was not stopped or answered late has proven nothing', () => {
  for (const bad of [true, undefined]) fails((p) => { p.cancelled.finishedFirst = bad; }, /proven nothing/);
  for (const bad of [false, undefined]) fails((p) => { p.cancelled.pictureStarted = bad; }, /never started/);
  for (const bad of ['nothing_to_shrink', 'ok', 'threw', 'unreadable', undefined]) fails((p) => { p.cancelled.answer = bad; }, /not a stop/);
  for (const bad of ['finished', 'crash', '', undefined]) fails((p) => { p.cancelled.picture = bad; }, /not stopped by Cancel/);
  for (const bad of [2001, undefined]) fails((p) => { p.cancelled.answerMs = bad; }, /limit 2000/);
});

test('STORY-126 cancelled: nothing is left of it, and the watcher has to have seen the process and the file before, so that seeing none means something', () => {
  fails((p) => { p.processes.serviceSeenWhileCancelling = 0; }, /blind/);
  fails((p) => { p.processes.filesWhileCancelling = 0; }, /wrong folder/);
  fails((p) => { p.processes.looksAfterCancel = 2; }, /at least 3/);
  fails((p) => { p.processes.serviceLeftAfterCancel = 1; }, /left a second after/);
  fails((p) => { p.processes.filesLeftAfterCancel = 1; }, /file\(s\) left/);
  for (const bad of [1200, undefined]) fails((p) => { p.processes.serviceLingeredMs = bad; }, /was not stopped, it finished/);
});

test('STORY-126 no case holds the JavaScript thread longer than the limit of every other file, and no limit is a failure', () => {
  for (const name of ['good', 'damaged', 'slow', 'cancelled']) for (const bad of [3001, undefined]) fails((p) => { p[name].longestJsBlockMs = bad; }, /looks frozen/);
  assert.ok(checkPictures(good(), undefined).fail.length > 0);
});

test('STORY-126 the lines of the watcher become the figures: only isolated users count, the app itself does not', () => {
  const app = 'u0_a190 100 400000 dev.fhr.app;'; const service = (pid, peak) => `u0_i${pid % 90} ${pid} ${peak} dev.fhr.app;`;
  const s = summarise([`pictures good|10.00|1|${app}${service(201, 122880)}`, `pictures slow|20.00|1|${app}${service(202, 204800)}`, `pictures cancel|30.00|1|${app}`, `pictures cancel|30.20|1|${app}${service(203, 1024)}`, `pictures wait|31.00|0|${app}${service(203, 1024)}`, `pictures wait|31.12|0|${app}${service(203, 1024)}`, `pictures wait|31.30|0|${app}`, `pictures gone|32.00|0|${app}`, `pictures gone|32.10|0|${app}\r`, 'ps: bad', ''].join('\n'));
  assert.deepEqual(s, { looksWhileCancelling: 2, serviceSeenWhileCancelling: 1, filesWhileCancelling: 1, looksAfterCancel: 2, serviceLeftAfterCancel: 0, filesLeftAfterCancel: 0, serviceLingeredMs: 120, names: ['dev.fhr.app'], processes: 3, peakMb: { good: 120, slow: 200 } });
  assert.equal(summarise(`pictures gone|1.0|2|${service(7, 1)}`).serviceLeftAfterCancel, 1);
  assert.equal(summarise('').looksAfterCancel, 0);
});

test('STORY-126 the watcher writes a line only during the picture stages, with the files and the processes of the app', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-watch-')); mkdirSync(join(dir, 'files')); mkdirSync(join(dir, 'cache')); mkdirSync(join(dir, 'bin'));
  const report = (text) => writeFileSync(join(dir, 'files/engines-report.json'), text); const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  writeFileSync(join(dir, 'bin/ps'), `#!/bin/sh\necho 'USER PID NAME'\necho 'root 1 init'\necho 'u0_a190 ${process.pid} dev.fhr.app'\necho 'u0_i7 999999999 dev.fhr.app'\n`); chmodSync(join(dir, 'bin/ps'), 0o755);
  writeFileSync(join(dir, 'cache/engine-1.pdf'), ''); writeFileSync(join(dir, 'cache/other'), ''); report('{"stage":"memory","atMs":1}');
  const child = spawn('bash', [join(import.meta.dirname, 'watch-picture-process.sh'), 'dev.fhr.app', dir], { env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}` } }); let out = ''; child.stdout.on('data', (d) => { out += d; });
  try {
    await pause(600); assert.equal(out, '', 'silent before the picture stages');
    report('{"stage":"pictures cancel","atMs":2}'); for (let i = 0; i < 100 && !out.includes('\n'); i++) await pause(100);
    const [line] = out.split('\n'); assert.match(line, new RegExp(`^pictures cancel\\|[\\d.]+\\|1\\|u0_a190 ${process.pid} [1-9]\\d+ dev\\.fhr\\.app;u0_i7 999999999 0 dev\\.fhr\\.app;$`));
    report('{"runtime":{},"pictures":{}}'); await pause(700); const quiet = out; await pause(700); assert.equal(out, quiet, 'silent when the report is finished');
  } finally { child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
});

test('STORY-126 the engine self-test starts the watcher before the flow, as root, and puts what it saw into the report that the gate reads; the gate needs the part', () => {
  const sh = readFileSync(join(import.meta.dirname, 'run-engines-selftest.sh'), 'utf8');
  const at = ['\nadb root', '\nadb shell sh /data/local/tmp/fhr-watch.sh', '\nrun_flow ||', '\nadb pull', '\nnode scripts/ci/picture-processes.mjs'].map((s) => sh.indexOf(s));
  assert.ok(at.every((v, i) => v > (i ? at[i - 1] : 0)), String(at));
  const dir = mkdtempSync(join(tmpdir(), 'fhr-pic-'));
  try {
    const file = join(dir, 'r.json'); const log = join(dir, 'w.txt'); writeFileSync(log, 'pictures gone|1.0|0|\n');
    const merge = () => spawnSync('node', ['scripts/ci/picture-processes.mjs', '--log', log, '--report', file], { cwd: ROOT, encoding: 'utf8' });
    writeFileSync(file, '{"pictures":{"secondPass":"x"}}'); assert.equal(merge().status, 0); const merged = JSON.parse(readFileSync(file, 'utf8')); assert.equal(merged.pictures.secondPass, 'x'); assert.equal(merged.pictures.processes.looksAfterCancel, 1);
    writeFileSync(file, '{}'); assert.equal(merge().status, 1);
    writeFileSync(file, JSON.stringify({ smoke: [], h1: {}, fixtures: [], timing: {}, memory: {}, caps: [] }));
    const gate = spawnSync('node', ['scripts/ci/check-engines-report.mjs', '--report', file, '--expected', file, '--thresholds', file], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(gate.status, 1); assert.match(gate.stderr, /no pictures section/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("STORY-126 the stages have the same names in the app and in the watcher's summary", () => {
  const app = readFileSync(join(ROOT, 'apps/mobile/modules/fhr-pdf/picture-check.ts'), 'utf8'); const ci = readFileSync(join(import.meta.dirname, 'picture-processes.mjs'), 'utf8');
  for (const s of ['pictures good', 'pictures slow', 'pictures cancel', 'pictures wait', 'pictures gone']) { assert.ok(app.includes(`'${s}'`), s); assert.ok(ci.includes(`'${s}'`), s); }
});
