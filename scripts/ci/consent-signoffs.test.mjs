// STORY-091 (security review of PR #119, L1): a migration cannot publish a consent text that has no compliance sign-off. Run: node --test scripts/ci/consent-signoffs.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  // A folder of its own: what this repository has signed changes with every compliance review.
  const dir = mkdtempSync(join(tmpdir(), 'fhr-summary-'));
  try {
    mkdirSync(join(dir, 'packages/core/src'), { recursive: true });
    mkdirSync(join(dir, 'docs/compliance'), { recursive: true });
    writeFileSync(join(dir, 'packages/core/src/consent-versions.ts'), "export const CONSENT_VERSIONS = {\n  privacy_notice: 'privacy-0123abcd',\n  parental: 'parental-0123abcd',\n} as const;\n");
    const out = join(dir, 'summary.md');
    const summary = (signoffs) => {
      writeFileSync(join(dir, 'docs/compliance/consent-signoffs.txt'), signoffs);
      writeFileSync(out, '');
      const r = cli(dir, 'summary', { GITHUB_STEP_SUMMARY: out });
      assert.equal(r.status, 0, r.stderr);
      return readFileSync(out, 'utf8');
    };
    const one = summary(sign('privacy-0123abcd'));
    assert.match(one, /not signed off/);
    assert.match(one, /- parental parental-0123abcd/);
    assert.doesNotMatch(one, /privacy-0123abcd/);
    assert.match(summary(sign('privacy-0123abcd') + sign('parental-0123abcd')), /Every shipped version is signed off/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('STORY-091 a comment sign inside a string hides nothing', () => {
  for (const before of ["select 'image/*';", "select 'it''s /* here';", "select '--', 'a/*b';"]) {
    const sql = `${before}\ninsert into public.consent_text_versions (kind, text_version) values ('parental', 'parental-0123abcd');\n/* end */\n`;
    assert.match(problems(sql).join(), /parental-0123abcd has no sign-off line/, before);
  }
  assert.deepEqual(problems("-- it's commented: insert into consent_text_versions\n/* don't: insert into consent_text_versions */\nselect 1;\n"), []);
});

test('STORY-091 nothing may follow the rows but the end, "on conflict do nothing" or "returning"', () => {
  const insert = "insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0123abcd')";
  for (const tail of [';', '', ' on conflict do nothing;', ' on conflict (kind, text_version) do nothing;', ' on conflict on constraint c_pkey do nothing returning kind;', ' returning kind;']) {
    assert.deepEqual(problems(insert + tail, sign('privacy-0123abcd')), [], tail);
  }
  for (const tail of [
    " union all select 'privacy_notice', 'privacy-ffffffff';",
    " on conflict (kind) do update set text_version = 'privacy-ffffffff';",
    ', (select kind from t);',
    ',;',
    ' except select 1;',
  ]) assert.notDeepEqual(problems(insert + tail, sign('privacy-0123abcd')), [], tail);
});
