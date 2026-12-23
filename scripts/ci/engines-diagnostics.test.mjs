// Self-test for scripts/ci/engines-diagnostics.sh (docs/CI.md, "Engine self-test: what ended the driver"). Run: node --test scripts/ci/engines-diagnostics.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = join(import.meta.dirname, 'engines-diagnostics.sh').replaceAll('\\', '/');
const bash = (code, env = {}, input) => spawnSync('bash', ['-c', `set -euo pipefail; source '${script}'; ${code}`], { encoding: 'utf8', input, env: { ...process.env, ...env }, timeout: 60_000 });

const KEPT = [
  '12-23 07:15:59.000 I/lowmemorykiller(  201): Kill \'dev.mobile.maestro\' (4001), uid 10217, oom_score_adj 0',
  '12-23 07:15:59.000 I/ActivityManager(  646): Process dev.mobile.maestro (pid 4001) has died: fg SVC',
  '12-23 07:15:59.000 I/ActivityManager(  646): Killing 4001:dev.mobile.maestro/u0a217 (adj 0): stop',
  '12-23 07:15:59.000 I/ActivityManager(  646): Force stopping dev.mobile.maestro.test appid=10218',
  '12-23 07:15:59.000 I/am_proc_died(  646): [0,4001,dev.mobile.maestro,0,2]',
  '12-23 07:15:59.000 I/am_low_memory(  646): 12',
  '12-23 07:15:59.000 E/AndroidRuntime( 4001): FATAL EXCEPTION: main',
  '12-23 07:15:59.000 F/libc    ( 4001): Fatal signal 11 (SIGSEGV)',
];
const DROPPED = [
  '12-23 07:15:58.000 D/Maestro ( 4001): Requesting view hierarchy',
  '12-23 07:15:58.000 I/Maestro ( 4001): deviceInfo',
  '12-23 07:15:58.000 I/ActivityManager(  646): Start proc 3746:dev.fhr.app/u0a216 for next-top-activity',
  '12-23 07:15:58.000 I/dev.fhr.app( 3746): Background concurrent mark compact GC freed 4352KB',
];

test('the filter keeps what ends a process or runs out of memory, and drops the driver\'s polling', () => {
  const r = bash('diag_filter', {}, [...KEPT, ...DROPPED].join('\n') + '\n');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), KEPT);
});

test('start, report and stop end with status 0 and leave nothing running, also when the device answers nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-diag-'));
  try {
    for (const [body, seen] of [["case \"$*\" in *meminfo*) echo 'MemAvailable: 1 kB' ;; esac", /MemAvailable: 1 kB/], ['exit 1', /memory when the flow failed/]]) {
      writeFileSync(join(dir, 'adb'), `#!/bin/sh\n${body}\n`);
      chmodSync(join(dir, 'adb'), 0o755);
      const r = bash('trap diag_stop EXIT; diag_start; diag_report', { PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir });
      assert.equal(r.status, 0, r.stderr); // a hang would be a timeout: the sampler holds the output open until diag_stop
      assert.match(r.stdout, seen);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('after a failed attempt the exception and stack of maestro.log are printed, without screen dumps, and only of this attempt', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-diag-'));
  try {
    writeFileSync(join(dir, 'adb'), '#!/bin/sh\nexit 0\n');
    chmodSync(join(dir, 'adb'), 0o755);
    mkdirSync(join(dir, 'dbg/.maestro/tests/t'), { recursive: true });
    writeFileSync(join(dir, 'marker'), '');
    const log = 'INFO start\n[ERROR] maestro.MaestroException$UnableToClearState: no\n\tat maestro.drivers.AndroidDriver.clearAppState(AndroidDriver.kt:1)\n{"attributes":{"text":"x"}}\nCaused by: java.io.IOException: closed\n';
    const r = bash(`sleep 1; printf '%s' "$LOG" > '${dir}/dbg/.maestro/tests/t/maestro.log'; diag_attempt 2 '${dir}/marker' '${dir}/dbg'`, { PATH: `${dir}:${process.env.PATH}`, HOME: dir, LOG: log });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /attempt 2 failed/);
    assert.match(r.stdout, /UnableToClearState: no\n\tat maestro\.drivers/);
    assert.match(r.stdout, /Caused by: java\.io\.IOException/);
    assert.doesNotMatch(r.stdout, /attributes|INFO start/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
