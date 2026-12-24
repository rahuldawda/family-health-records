// Self-test of assert-secure-windows.sh (STORY-015): it must fail when FLAG_SECURE is missing from any window of the app. The dumps are made up, in the layout the script expects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = join(import.meta.dirname, 'assert-secure-windows.sh');
const win = (i, fl, { name = 'dev.fhr.app/dev.fhr.app.MainActivity', pkg = 'dev.fhr.app' } = {}) =>
  `  Window #${i} Window{${i}a2b u0 ${name}}:\n    mDisplayId=0 mSession=Session{1}\n    mOwnerUid=10100 showForAllUsers=false package=${pkg} appop=NONE\n`
  + `    mAttrs={(0,0)(fillxfill) ty=APPLICATION fmt=TRANSLUCENT\n${fl === null ? '' : `      fl=${fl}\n`}      pfl=SECURE USE_BLAST}\n`;
const secure = 'LAYOUT_IN_SCREEN SECURE HARDWARE_ACCELERATED';
const open = 'LAYOUT_IN_SCREEN HARDWARE_ACCELERATED';

const run = (min, ...windows) => {
  const file = join(mkdtempSync(join(tmpdir(), 'secwin-')), 'dump.txt');
  writeFileSync(file, `WINDOW MANAGER WINDOWS (dumpsys window windows)\n${windows.join('')}`);
  return spawnSync('bash', [script, String(min), file], { encoding: 'utf8' });
};

test('STORY-015 all windows secure passes, and another app’s window is not counted', () => {
  const r = run(3, win(0, secure), win(1, secure), win(2, secure), win(3, open, { name: 'StatusBar', pkg: 'com.android.systemui' }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ok \(3 windows, all SECURE\)/);
});

test('STORY-015 one window without the flag fails, also when only its private flags say SECURE', () => {
  const r = run(2, win(0, secure), win(1, open));
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /1 of 2 windows/);
});

test('STORY-015 a window of ours named without the package in its title is still ours', () => {
  assert.equal(run(2, win(0, secure), win(1, open, { name: 'PopupWindow:1f' })).status, 1);
});

test('STORY-015 fewer windows than the state must have fails', () => {
  assert.equal(run(2, win(0, secure)).status, 1);
  assert.equal(run(1).status, 1);
});

test('STORY-015 flags that cannot be read fail', () => {
  const r = run(1, win(0, null));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /flags not read/);
});
