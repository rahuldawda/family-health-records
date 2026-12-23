// STORY-091 (security review of PR #119, L1): a migration cannot publish a consent text that has no compliance sign-off. Run: node --test scripts/ci/consent-signoffs.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { KNOWN_UNSIGNED, migrationProblems } from './consent-signoffs.mjs';

const root = resolve(import.meta.dirname, '../..');
const sign = (v) => `signed-off ${v} compliance-reviewer 2026-12-23\n`;
const problems = (sql, signoffs = '', name = '20270101000000_x.sql') => migrationProblems([{ name, sql }], signoffs);

test('STORY-091 an insert of a version with no sign-off line is refused, however it is written', () => {
  for (const sql of [
    "insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0123abcd');",
    "INSERT INTO consent_text_versions(kind, text_version)\nVALUES\n  ('privacy_notice', 'privacy-0123abcd')\non conflict (kind, text_version) do nothing;",
    'insert into "public"."consent_text_versions" (kind, text_version, published_at) values (\'privacy_notice\', \'privacy-0123abcd\', now() - interval \'1 day\');',
    "create function f() returns void language plpgsql as $$ begin insert into public.consent_text_versions values ('privacy_notice', 'privacy-0123abcd'); end $$;",
    "select '--'; insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0123abcd');",
  ]) {
    assert.match(problems(sql).join(), /privacy-0123abcd has no sign-off line/, sql);
    assert.deepEqual(problems(sql, sign('privacy-0123abcd')), [], sql);
  }
});

test('STORY-091 every row of one insert needs its own line', () => {
  const sql = "insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0123abcd'), ('family_visibility', 'family-0123abcd');";
  assert.deepEqual(problems(sql, sign('privacy-0123abcd')).length, 1);
  assert.match(problems(sql, sign('privacy-0123abcd'))[0], /family-0123abcd/);
});

test('STORY-091 a write whose version cannot be read from the text is refused', () => {
  for (const sql of [
    'insert into public.consent_text_versions (kind, text_version) select kind, v from t;',
    "insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', p_version);",
    "insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-' || 'x');",
    "update public.consent_text_versions set text_version = 'privacy-0123abcd';",
    'copy public.consent_text_versions from stdin;',
  ]) assert.notDeepEqual(problems(sql, sign('privacy-0123abcd')), [], sql);
});

test('STORY-091 comments and reads are not writes', () => {
  assert.deepEqual(problems("-- insert into public.consent_text_versions values ('a', 'a-0123abcd');\n/* insert into consent_text_versions */\nselect 1 from public.consent_text_versions; -- insert into consent_text_versions\n"), []);
});

test('STORY-091 the one known unsigned insert is the disclaimer of 20261222045000, by file and version, and nothing else passes with it', () => {
  assert.deepEqual(KNOWN_UNSIGNED, { '20261222045000_slice5_disclaimer_ack.sql': ['disclaimer-ca2e694a'] });
  const sql = "insert into public.consent_text_versions (kind, text_version) values ('disclaimer', 'disclaimer-ca2e694a');";
  assert.deepEqual(problems(sql, '', '20261222045000_slice5_disclaimer_ack.sql'), []);
  assert.equal(problems(sql, '', '20270101000000_again.sql').length, 1);
  assert.equal(problems(sql.replace('ca2e694a', '00000000'), '', '20261222045000_slice5_disclaimer_ack.sql').length, 1);
});

const cli = (cwd, command, env = {}) => spawnSync(process.execPath, [join(import.meta.dirname, 'consent-signoffs.mjs'), command, cwd], { encoding: 'utf8', env: { ...process.env, ...env } });

test('STORY-091 the check passes on this repository and fails on one with an unsigned insert', () => {
  const here = cli(root, 'check');
  assert.equal(here.status, 0, here.stdout + here.stderr);
  const dir = mkdtempSync(join(tmpdir(), 'fhr-signoff-'));
  try {
    mkdirSync(join(dir, 'backend/supabase/migrations'), { recursive: true });
    writeFileSync(join(dir, 'backend/supabase/migrations/20270101000000_x.sql'), "insert into public.consent_text_versions (kind, text_version) values ('parental', 'parental-0123abcd');\n");
    const bad = cli(dir, 'check'); // no sign-off file at all
    assert.equal(bad.status, 1);
    assert.match(bad.stdout + bad.stderr, /parental-0123abcd has no sign-off line/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('STORY-091 a preview says which shipped versions are not signed off, in the job summary, and does not fail', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-summary-'));
  try {
    const out = join(dir, 'summary.md');
    writeFileSync(out, '');
    const r = cli(root, 'summary', { GITHUB_STEP_SUMMARY: out });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /not signed off/);
    assert.match(r.stdout, /privacy_notice privacy-[0-9a-f]{8}/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
