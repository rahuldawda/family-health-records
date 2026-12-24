#!/usr/bin/env node
// Amendment to a PROTECTED driver (STORY-001 AC3, Android upload), team lead fast path: clean-up of test data only (24 Dec 2026).
// Since S5-A12 (STORY-108) an upload also saves the values read from the report. The driver's clean-up before the photo flow deleted the documents alone, and the
// database refuses to leave a value without its report (lab_values_source_required; #169, job 159058245111). The clean-up now deletes the person's values first, in the
// order the product itself uses (purge_document, purge_profile, purge_account, delete_expired_uploads). No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-001-clean-values-first.mjs --check
//   node docs/testing/s5-protected-amendments/amend-001-clean-values-first.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-001-upload.sh';
const old = `$PSQL -c "delete from public.documents where profile_id = '$OWNER_PROFILE'" >/dev/null`;
const next = `$PSQL -c "delete from public.lab_values where profile_id = '$OWNER_PROFILE'; delete from public.documents where profile_id = '$OWNER_PROFILE'" >/dev/null`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the clean-up is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
