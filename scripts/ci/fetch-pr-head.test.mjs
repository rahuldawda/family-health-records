// Self-test for scripts/ci/fetch-pr-head.sh on throwaway repositories, and for the ci.yml step that uses it. Run: node --test scripts/ci/fetch-pr-head.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

const script = join(import.meta.dirname, 'fetch-pr-head.sh').replaceAll('\\', '/');
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const run = (cwd, sha) => spawnSync('bash', [script, ...(sha === undefined ? [] : [sha])], { cwd, encoding: 'utf8' });

test('a head in the clone passes, a missing one is fetched by SHA, and one that cannot be had fails', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-head-'));
  try {
    const origin = join(dir, 'origin'); const clone = join(dir, 'clone');
    git(dir, 'init', '-q', '-b', 'main', origin);
    git(origin, 'config', 'uploadpack.allowAnySHA1InWant', 'true'); // as GitHub serves a commit by its SHA
    git(origin, 'commit', '-q', '--allow-empty', '-m', 'base');
    git(dir, 'clone', '-q', pathToFileURL(origin).href, clone);
    const present = git(clone, 'rev-parse', 'HEAD');
    // made after the clone, on no branch: no ref leads to it
    const later = git(origin, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'head of the pull request');

    assert.equal(run(clone, present).status, 0);
    assert.equal(run(clone, later).status, 0);
    assert.equal(git(clone, 'cat-file', '-t', later), 'commit');
    for (const bad of ['0'.repeat(40), 'main', '', undefined]) {
      const r = run(clone, bad);
      assert.equal(r.status, 1, String(bad));
      assert.match(r.stdout, /::error title=Stale-revert guard::/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the ci.yml step takes the head SHA from the event, checks that it is there, and runs the guard on it, with no refs/pull/', () => {
  const yml = readFileSync(join(import.meta.dirname, '../../.github/workflows/ci.yml'), 'utf8');
  const step = yml.split(/\n {6}- /).find((s) => s.startsWith('name: Stale-revert guard'));
  assert.ok(step);
  assert.match(step, /PR_HEAD_SHA: \$\{\{ github\.event\.pull_request\.head\.sha \}\}/);
  assert.match(step, /bash scripts\/ci\/fetch-pr-head\.sh "\$\{PR_HEAD_SHA\}"\n[\s\S]*node scripts\/ci\/check-stale-revert\.mjs --base origin\/main --head "\$\{PR_HEAD_SHA\}"/);
  assert.doesNotMatch(step, /continue-on-error|\|\| true/);
  assert.doesNotMatch(yml, /refs\/pull\//);
});
