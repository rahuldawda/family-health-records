import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMigrations } from './check-migrations.mjs';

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
