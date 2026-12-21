#!/usr/bin/env node
// Amendment to a PROTECTED test (backend/supabase/tests/STORY-088_record_consent_again.test.sql), qa-lead, 21 Dec 2026, security's Low on #62: "current" means the newest text that is ALREADY published (published_at <= now()).
// 1. The setup dates the current texts one minute in the past (not the future) and the fixture's own texts a day in the past, so older stays older.
// 2. Two texts dated tomorrow (newer, not yet published) are added; they are not the current ones: asking with them is refused (consent_missing), and the current ones are still accepted afterwards (the existing success case).
// The plan goes from 29 to 30. The race of two parallel calls is a new file: backend/supabase/functions/tests/STORY-088.consent-again-race.int.test.ts (pgTAP drives one session).
//
//   node docs/testing/s4/amend-s4-10-consent-again.mjs --check
//   node docs/testing/s4/amend-s4-10-consent-again.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-088_record_consent_again.test.sql';
const edits = [
  ['select plan(29);', 'select plan(30);'],
  ['-- the current texts are the newest published ones; the fixture\'s own versions are older\ninsert into public.consent_text_versions (kind, text_version, published_at) values\n  (\'privacy_notice\', \'privacy-aaaaaaaa\', now() + interval \'1 minute\'), (\'family_visibility\', \'family-bbbbbbbb\', now() + interval \'1 minute\');',
   '-- the current texts are the newest ALREADY published ones (published_at <= now()); the fixture\'s own versions are older; two newer texts dated tomorrow are not published yet, so they are not current\n'
   + 'update public.consent_text_versions set published_at = now() - interval \'1 day\' where text_version in (\'privacy-0a1b2c3d\', \'family-4e5f6a7b\');\n'
   + 'insert into public.consent_text_versions (kind, text_version, published_at) values\n'
   + '  (\'privacy_notice\', \'privacy-aaaaaaaa\', now() - interval \'1 minute\'), (\'family_visibility\', \'family-bbbbbbbb\', now() - interval \'1 minute\'),\n'
   + '  (\'privacy_notice\', \'privacy-cccccccc\', now() + interval \'1 day\'), (\'family_visibility\', \'family-dddddddd\', now() + interval \'1 day\');'],
  ["select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-4e5f6a7b')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor an older family text');",
   "select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-aaaaaaaa', 'family-4e5f6a7b')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor an older family text');\n"
   + "select is(pg_temp.as_call('a3', $$select public.record_my_consent_again('privacy-cccccccc', 'family-dddddddd')$$), 'err:P0001:consent_missing', 'STORY-088 AC12 nor texts dated in the future: not published yet, so not current (the published ones are still accepted below)');"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => old.slice(0, 60));
if (problems.length) { process.stderr.write(`${file}: not found exactly once: ${problems.join(' | ')}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text;
for (const [old, neu] of edits) out = out.replace(old, () => neu);
writeFileSync(resolve(root, file), out);
process.stdout.write(`amended ${file}\n`);
