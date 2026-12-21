// Self-test for the protected list: the frozen file plus one file per story in the .d directory.
// Run: node --test scripts/ci/protected-list.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decide, JOBS } from './changes.mjs';
import { readProtected } from './protected-list.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ran = (r) => JOBS.filter((j) => r.run[j]);

/** A throw-away git repository with the given files (path -> text), all tracked. */
function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-protected-'));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  return dir;
}
const hygiene = (dir) => spawnSync('node', [resolve(here, 'check-repo-hygiene.mjs'), '--root', dir], { encoding: 'utf8' });
const BASE = { 'README.md': '# Family Health Records\n', '.claude/protected-tests.txt': '# frozen\na/old.test.ts\n', 'a/old.test.ts': 'x' };

test('readProtected: the union of the frozen list and every .d file, comments and blanks ignored, each path once', () => {
  const dir = repo({
    ...BASE,
    '.claude/protected-tests.d/story-1.txt': '# STORY-1\n\nb/one.test.ts\na/old.test.ts\n',
    '.claude/protected-tests.d/story-2.txt': 'c/two.test.ts\nb/one.test.ts  \n',
    '.claude/protected-tests.d/notes.md': 'not/a/list.test.ts\n',
  });
  try { assert.deepEqual(readProtected(dir), ['a/old.test.ts', 'b/one.test.ts', 'c/two.test.ts']); } finally { rmSync(dir, { recursive: true }); }
});

test('readProtected: no .d directory is fine, and no frozen file is fine', () => {
  const a = repo({ '.claude/protected-tests.txt': 'a.test.ts\n' });
  const b = repo({ '.claude/protected-tests.d/s.txt': 'b.test.ts\n' });
  try { assert.deepEqual(readProtected(a), ['a.test.ts']); assert.deepEqual(readProtected(b), ['b.test.ts']); } finally { rmSync(a, { recursive: true }); rmSync(b, { recursive: true }); }
});

test('a test listed only in the .d directory is protected: changing it runs every job', () => {
  const dir = repo({ ...BASE, '.claude/protected-tests.d/story-9.txt': 'packages/core/test/new.test.ts\n' });
  try {
    const protectedTests = readProtected(dir);
    const r = decide(['packages/core/test/new.test.ts', 'docs/a.md'], [{ name: '@fhr/core', path: 'packages/core' }], [], protectedTests);
    assert.deepEqual(ran(r), JOBS);
    assert.match(r.reason, /protected test/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('hygiene: an entry in the .d directory that is present and tracked passes', () => {
  const dir = repo({ ...BASE, '.claude/protected-tests.d/story-1.txt': 'b/one.test.ts\n', 'b/one.test.ts': 'x' });
  try { const r = hygiene(dir); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /2 protected tests present/); } finally { rmSync(dir, { recursive: true }); }
});

test('hygiene: a file listed in the .d directory that is missing fails', () => {
  const dir = repo({ ...BASE, '.claude/protected-tests.d/story-1.txt': 'b/gone.test.ts\n' });
  try { const r = hygiene(dir); assert.equal(r.status, 1); assert.match(r.stderr, /protected test is missing: b\/gone\.test\.ts/); } finally { rmSync(dir, { recursive: true }); }
});

test('hygiene: the same path in two files is allowed and counted once', () => {
  const dir = repo({
    ...BASE,
    '.claude/protected-tests.d/story-1.txt': 'a/old.test.ts\nb/one.test.ts\n',
    '.claude/protected-tests.d/story-2.txt': 'b/one.test.ts\n',
    'b/one.test.ts': 'x',
  });
  try { const r = hygiene(dir); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /2 protected tests present/); } finally { rmSync(dir, { recursive: true }); }
});
