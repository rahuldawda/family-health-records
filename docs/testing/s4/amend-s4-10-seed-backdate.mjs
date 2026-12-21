#!/usr/bin/env node
// Amendment to a PROTECTED test (backend/supabase/tests/STORY-088_record_consent_again.test.sql), qa-lead, 21 Dec 2026, test data only: the seed (backend/supabase/seed.sql) publishes its draft texts (privacy-bdd19ab8,
// family-2f7d3c75, ...) when the database is created, so on a database less than a minute old they are NEWER than the test's "current" texts, dated one minute ago, and case 20 failed with consent_missing.
// The setup now dates EVERY text version of both kinds that exists before the test's own rows one day back, whatever its name, so the only texts that are current are the test's. Assertions unchanged.
//
//   node docs/testing/s4/amend-s4-10-seed-backdate.mjs --check
//   node docs/testing/s4/amend-s4-10-seed-backdate.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-088_record_consent_again.test.sql';
const OLD = "update public.consent_text_versions set published_at = now() - interval '1 day' where text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b');";
const NEW = "update public.consent_text_versions set published_at = now() - interval '1 day' where kind in ('privacy_notice', 'family_visibility'); -- every text there is so far, the seed's drafts included (they are published when the database is created)";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
