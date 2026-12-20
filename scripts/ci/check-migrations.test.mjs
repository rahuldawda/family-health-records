import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAddedAfterBase, checkAgainstBase, checkMigrations } from './check-migrations.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const d = 'backend/supabase/migrations/';
test('distinct 14-digit versions pass', () => {
  assert.deepEqual(checkMigrations([`${d}20261220100000_a.sql`, `${d}20261220100001_b.sql`]), []);
});
test('two files with the same version fail and both are named', () => {
  const e = checkMigrations([`${d}20261220210000_s4_4.sql`, `${d}20261220210000_s4_7.sql`, `${d}20261220220000_c.sql`]);
  assert.equal(e.length, 1);
  assert.match(e[0], /20261220210000/);
  assert.match(e[0], /s4_4/); assert.match(e[0], /s4_7/);
});
test('a prefix that is not 14 digits fails', () => {
  assert.equal(checkMigrations([`${d}2026122021000_short.sql`]).length, 1);
  assert.equal(checkMigrations([`${d}202612202100000_long.sql`]).length, 1);
  assert.equal(checkMigrations([`${d}notadate_x.sql`]).length, 1);
  assert.equal(checkMigrations([`${d}20261220210000.sql`]).length, 1);
});

test('an added migration older than or equal to the newest on the base fails; a newer one passes', () => {
  const base = [`${d}20261220170000_a.sql`, `${d}20261220180000_s4_1.sql`];
  assert.deepEqual(checkAddedAfterBase([`${d}20261220190000_new.sql`], base), []);
  assert.equal(checkAddedAfterBase([`${d}20261220170000_s4_3.sql`], base).length, 1);   // the #15 case
  assert.equal(checkAddedAfterBase([`${d}20261220180000_same.sql`], base).length, 1);
  assert.deepEqual(checkAddedAfterBase([], base), []);
  assert.deepEqual(checkAddedAfterBase([`${d}20261220100000_x.sql`], []), []);
});
test('git part: added files are those HEAD has and the base ref lacks; an unresolvable base is a warning, not an error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
  g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@example.invalid'); g('config', 'user.name', 't');
  mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, d, '20261220180000_s4_1.sql'), 'select 1;'); g('add', '-A'); g('commit', '-q', '-m', 'base');
  g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.deepEqual(checkAgainstBase(dir, execFileSync), { errors: [], warnings: [] });                    // nothing added
  writeFileSync(join(dir, d, '20261220170000_s4_3.sql'), 'select 2;'); g('add', '-A'); g('commit', '-q', '-m', 'branch');
  assert.equal(checkAgainstBase(dir, execFileSync).errors.length, 1);                                       // older than the base's newest
  writeFileSync(join(dir, d, '20261220190000_ok.sql'), 'select 3;'); g('rm', '-q', '-f', d + '20261220170000_s4_3.sql'); g('add', '-A'); g('commit', '-q', '-m', 'fix');
  assert.deepEqual(checkAgainstBase(dir, execFileSync), { errors: [], warnings: [] });
  g('update-ref', '-d', 'refs/remotes/origin/main');
  const r = checkAgainstBase(dir, execFileSync);
  assert.equal(r.errors.length, 0); assert.match(r.warnings[0], /not checked/);
});
