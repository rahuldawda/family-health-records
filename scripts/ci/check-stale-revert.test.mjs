// Self-test for check-stale-revert.mjs on throwaway repositories. Run: node --test scripts/ci/check-stale-revert.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const script = resolve(import.meta.dirname, 'check-stale-revert.mjs');
function repo() {
  const d = mkdtempSync(join(tmpdir(), 'stale-'));
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@example.test'); g('config', 'user.name', 't');
  const put = (f, t) => { mkdirSync(join(d, f, '..'), { recursive: true }); writeFileSync(join(d, f), t); };
  const commit = (m) => { g('add', '-A'); g('commit', '-q', '-m', m); };
  const run = (head) => spawnSync('node', [script, '--base', 'main', '--head', head], { cwd: d, encoding: 'utf8' });
  return { d, g, put, commit, run };
}

test('a branch behind main, with its own change, passes', () => {
  const r = repo();
  r.put('a.txt', '1'); r.commit('a'); r.g('checkout', '-q', '-b', 'pr');
  r.put('own.txt', 'x'); r.commit('own');
  r.g('checkout', '-q', 'main'); r.put('a.txt', '2'); r.put('new.txt', 'n'); r.commit('main moves on');
  assert.equal(r.run('pr').status, 0);
  rmSync(r.d, { recursive: true });
});
test('a file main has, deleted only by the merge resolution, fails and is named', () => {
  const r = repo();
  r.put('a.txt', '1'); r.put('keep.txt', 'k'); r.commit('base'); r.g('checkout', '-q', '-b', 'pr');
  r.put('own.txt', 'x'); r.commit('own');
  r.g('checkout', '-q', 'main'); r.put('keep.txt', 'k2'); r.commit('main edits keep');
  r.g('checkout', '-q', 'pr'); r.g('merge', '-q', '--no-commit', '--no-ff', 'main'); r.g('rm', '-q', '-f', 'keep.txt'); r.g('commit', '-q', '-m', 'merge main');
  const out = r.run('pr');
  assert.equal(out.status, 1); assert.match(out.stderr, /keep\.txt/);
  rmSync(r.d, { recursive: true });
});
test('a file the PR deleted on purpose in its own commit passes', () => {
  const r = repo();
  r.put('a.txt', '1'); r.put('old.txt', 'o'); r.commit('base'); r.g('checkout', '-q', '-b', 'pr');
  r.g('rm', '-q', 'old.txt'); r.commit('remove old');
  assert.equal(r.run('pr').status, 0);
  rmSync(r.d, { recursive: true });
});
test('one commit taking five files back fails, and allow-revert in its message lets it pass', () => {
  for (const [msg, want] of [['stale checkout', 1], ['remove the old set, allow-revert', 0]]) {
    const r = repo();
    for (let i = 0; i < 6; i++) r.put(`f${i}.txt`, 'v1');
    r.commit('base'); r.g('checkout', '-q', '-b', 'pr');
    for (let i = 0; i < 6; i++) r.put(`f${i}.txt`, 'v2');
    r.commit('main-like change on the branch'); // becomes main's newest via the merge below
    r.g('checkout', '-q', 'main'); r.g('merge', '-q', '--ff-only', 'pr'); r.g('checkout', '-q', '-b', 'pr2');
    for (let i = 0; i < 6; i++) r.put(`f${i}.txt`, 'v1'); // back to a version main had before
    r.commit(msg);
    assert.equal(r.run('pr2').status, want, msg);
    rmSync(r.d, { recursive: true });
  }
});
