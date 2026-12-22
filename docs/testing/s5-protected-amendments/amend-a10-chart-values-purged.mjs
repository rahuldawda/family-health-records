#!/usr/bin/env node
// Fix of ONE PROTECTED pgTAP file (backend-engineer, S5-A10, 22 Dec 2026), no change of intent. The seed of STORY-013_chart_eligibility.test.sql inserts, for every profile, "a confirmed value
// on a document that was purged" (document_id null, no page). The S5-A10 migration (TL-4, check lab_values_source_required) requires a document and a page unless source_deleted is true,
// which is exactly what the purge leaves; the seed now says so (source_deleted = true). Assertions untouched.
//
//   node docs/testing/s5-protected-amendments/amend-a10-chart-values-purged.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a10-chart-values-purged.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-013_chart_eligibility.test.sql';
const old = "insert into public.lab_values (id, document_id, profile_id, raw_text, marker_code, value_normalised, unit_normalised, verification_status, verified_by, verified_at, taken_on)\n  select ('00000000-0000-0000-0000-00000000c1' || substr(p.id::text, 35, 2))::uuid, null, p.id, 'Synthetic', '13457-7', 100, 'mg/dL', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-01'";
const neu = "insert into public.lab_values (id, document_id, profile_id, raw_text, marker_code, value_normalised, unit_normalised, verification_status, verified_by, verified_at, taken_on, source_deleted)\n  select ('00000000-0000-0000-0000-00000000c1' || substr(p.id::text, 35, 2))::uuid, null, p.id, 'Synthetic', '13457-7', 100, 'mg/dL', 'confirmed', pg_temp.id('a1'), '2026-12-02 10:00:00+00', '2026-11-01', true";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
