#!/usr/bin/env node
// Amendment for S5-B5 (STORY-090), qa-lead, 21 Dec 2026, for the team lead to apply on the fast path (test data and scoping only; no expected number changes). From web-qa's run at 020d510.
//  1. Pollution. The harness trigger acknowledged the NEWEST published disclaimer version, and the "older wording" test published disclaimer-aaaaaaa1 100 seconds in the past, which becomes the newest
//     once the stack is older than that, so every later account met "Please read" (91 failures); the server also takes the newest published version as current. Now: (a) the trigger acknowledges the version the
//     app ships, CONSENT_VERSIONS.disclaimer (imported, not typed), if it is published; (b) the older wording is published 100 days in the past, clearly older than the migration's own version.
//  2. The 090 join test never pressed `invite-join` before the consent screens (a test bug): it does now.
//  3. A disclaimer record is not consent (security ruling: it records that the notice was shown, stays live until the purge, is never withdrawn, and the purge deletes it). Five queries that counted every
//     consent_records row now count consent kinds only (`kind <> 'disclaimer'`); the expected numbers are exactly as they were. The new pgTAP file STORY-090_disclaimer_purge.test.sql (a new file, not part of
//     this script) proves that after the purge no consent_records row of any kind keeps the account's id.
// Files: e2e/support/seed.ts, the STORY-090 web spec, the STORY-088 delete-account spec, STORY-091-consent and STORY-091-keyboard. Order: after amend-090-harness-acknowledges-disclaimer.mjs (and, in either order,
// amend-090-harness-trigger-scope.mjs: the anchors used here are lines that one does not touch).
//
//   node docs/testing/s5-protected-amendments/amend-090-web-test-data-and-scope.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-web-test-data-and-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const SEED = 'e2e/support/seed.ts';
const S090 = ['e2e/web/STORY-090-disclaimer', 'onboarding.spec.ts'].join('-');
const S088 = 'e2e/web/STORY-088-delete-account.spec.ts';
const S091C = 'e2e/web/STORY-091-consent.spec.ts';
const S091K = 'e2e/web/STORY-091-keyboard.spec.ts';

const NODISC = " and kind <> 'disclaimer'";

const edits = [
  // 1a. the trigger acknowledges the version the app ships
  { file: SEED, old: "import { spawnSync } from 'node:child_process';\n", new: "import { spawnSync } from 'node:child_process';\nimport { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';\n" },
  {
    file: SEED,
    old: "        select t.text_version into v from public.consent_text_versions t where t.kind = 'disclaimer' and t.published_at <= now() order by t.published_at desc limit 1;",
    new: "        select t.text_version into v from public.consent_text_versions t where t.kind = 'disclaimer' and t.text_version = '${(CONSENT_VERSIONS as Record<string, string>).disclaimer}' and t.published_at <= now();",
  },
  {
    file: SEED,
    old: '  -- The version is the newest published one at the time the account is created (nothing is typed here); until one is published (before the migration) the trigger writes nothing.',
    new: '  -- The version is the one the app ships (CONSENT_VERSIONS.disclaimer, imported), if it is published; until it is (before the migration) the trigger writes nothing.',
  },
  // 1b. the older wording is clearly older
  { file: S090, old: "${publishSql('disclaimer-aaaaaaa1', 100)}", new: "${publishSql('disclaimer-aaaaaaa1', 8640000)}" },
  // 2. the join test presses "Join"
  { file: S090, old: '  await page.goto(inviteUrl(token));\n  await acceptConsent(page);', new: "  await page.goto(inviteUrl(token));\n  await page.getByTestId('invite-join').click();\n  await acceptConsent(page);" },
  // 3. count consent kinds only
  { file: S088, old: "where account_id = '${sita.userId}' and subject_profile_id is null and withdrawn_at is null`)).toEqual([['0']]);", new: `where account_id = '\${sita.userId}' and subject_profile_id is null and withdrawn_at is null${NODISC}\`)).toEqual([['0']]);` },
  { file: S088, old: "where account_id = '${sita.userId}' and subject_profile_id is null and withdrawn_at is null`), 'consent is not restored by Keep')", new: `where account_id = '\${sita.userId}' and subject_profile_id is null and withdrawn_at is null${NODISC}\`), 'consent is not restored by Keep')` },
  { file: S088, old: "where account_id = '${fam.owner.userId}' and subject_profile_id is null and withdrawn_at is null`), 'own consent untouched')", new: `where account_id = '\${fam.owner.userId}' and subject_profile_id is null and withdrawn_at is null${NODISC}\`), 'own consent untouched')` },
  { file: S091C, old: "where u.email = '${sister}'`)).toEqual([['2']]);", new: "where u.email = '${sister}' and c.kind <> 'disclaimer'`)).toEqual([['2']]);" },
  { file: S091K, old: "where u.email = '${IDENTITIES.sister!.email}'`)).toEqual([['2']]);", new: "where u.email = '${IDENTITIES.sister!.email}' and c.kind <> 'disclaimer'`)).toEqual([['2']]);" },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
const bad = edits.filter((e) => texts.get(e.file).split(e.old).length - 1 !== 1);
if (bad.length) {
  for (const e of bad) process.stderr.write(`${e.file}: "${e.old.slice(0, 70).replace(/\n/g, ' ')}" is not found exactly once.\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
