#!/usr/bin/env node
// STORY-110: the apps now ask a member to agree again when their agreement is to an older text. e2e/support/seed.ts gave every seeded person the harness's own versions
// (privacy-0a1b2c3d, family-4e5f6a7b), so every web and Maestro flow that signs in a seeded person would meet "agree again" instead of its own screen. The seed now records the
// versions the app shows, imported from core, so a later text change cannot break the flows again. TEST DATA ONLY: no assertion changes.
// An older pair stays, explicit, for the STORY-110 tests: `seedFamilySql(OLDER_TEXT_VERSIONS)` seeds an owner who agreed to an earlier text.
//
// Who relied on the old values: nobody by value. TEXT_VERSIONS is used by name (e2e/support/flow.ts, seed-s5b.ts, e2e/web/support/family.ts, the STORY-067 and STORY-087 int
// tests), so they follow. The pgTAP files and fixtures that write privacy-0a1b2c3d or family-4e5f6a7b have their own literals, call the database directly and are not changed.
// backend/supabase/seed.sql (not protected, changed in the same branch) now dates the two harness versions a year back, so that the app's versions are the current ones.
//
//   node docs/testing/s5-protected-amendments/amend-110-seed-current-consent-v1.mjs --check
//   node docs/testing/s5-protected-amendments/amend-110-seed-current-consent-v1.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/support/seed.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const check = process.argv.includes('--check');

const edits = [
  [
    "export const TEXT_VERSIONS = { privacy_notice: 'privacy-0a1b2c3d', family_visibility: 'family-4e5f6a7b' } as const;",
    "export const TEXT_VERSIONS: { privacy_notice: string; family_visibility: string } = { privacy_notice: CONSENT_VERSIONS.privacy_notice, family_visibility: CONSENT_VERSIONS.family_visibility };\n"
      + "/** An earlier, still published, pair (backend/supabase/seed.sql): only for a test that needs a person who agreed to an older text (STORY-110). */\n"
      + "export const OLDER_TEXT_VERSIONS = { privacy_notice: 'privacy-0a1b2c3d', family_visibility: 'family-4e5f6a7b' } as const;",
  ],
  [
    "/** An owner (consented) with a family and their own profile. */\nexport const seedFamilySql = () => `\n  insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${TEXT_VERSIONS.privacy_notice}'), ('family_visibility', '${TEXT_VERSIONS.family_visibility}') on conflict do nothing;",
    "/** An owner (consented) with a family and their own profile. `agreedTo` is the current texts unless a test passes OLDER_TEXT_VERSIONS. */\nexport const seedFamilySql = (agreedTo: { privacy_notice: string; family_visibility: string } = TEXT_VERSIONS) => `\n  insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', '${TEXT_VERSIONS.privacy_notice}'), ('family_visibility', '${TEXT_VERSIONS.family_visibility}') on conflict do nothing;",
  ],
  [
    "('${IDS.owner}', 'privacy_notice', 'self', '${TEXT_VERSIONS.privacy_notice}', 'button', now()),\n    ('${IDS.owner}', 'family_visibility', 'self', '${TEXT_VERSIONS.family_visibility}', 'button', now());",
    "('${IDS.owner}', 'privacy_notice', 'self', '${agreedTo.privacy_notice}', 'button', now()),\n    ('${IDS.owner}', 'family_visibility', 'self', '${agreedTo.family_visibility}', 'button', now());",
  ],
];

let text = readFileSync(path, 'utf8');
const problems = edits.filter(([old]) => text.split(old).length !== 2).map(([old]) => `${file}: expected the old text once: ${old.slice(0, 80)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found once\n'); process.exit(0); }
for (const [old, next] of edits) text = text.replace(old, () => next);
writeFileSync(path, text);
process.stdout.write(`changed ${file}\n`);
