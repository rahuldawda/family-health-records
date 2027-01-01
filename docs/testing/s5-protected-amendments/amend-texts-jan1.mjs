#!/usr/bin/env node
// Amendment for the consent texts of 1 Jan 2027 (compliance-reviewer; branch lead/texts-jan1; OD-048, OD-049).
// TEST DATA ONLY: each pinned version of the four texts becomes the new one. No assertion changes: no test pins one of the old sentences
// (searched sentence by sentence in the whole repository), and the tests that compare with the files or the catalogue follow by themselves.
//   privacy  ccac321e -> 5a0eaba0   family   0f3fc767 -> dfeb4538
//   managed  7fd51e33 -> 086e0dea   parental a8bb4b97 -> fab506db
//
//   node docs/testing/s5-protected-amendments/amend-texts-jan1.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-texts-jan1.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
 [
  "apps/mobile/test/STORY-064.profile-form.test.tsx",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2]
  ]
 ],
 [
  "apps/mobile/test/STORY-092.child-approval.test.tsx",
  [
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "apps/mobile/test/helpers/consent-text.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "apps/web/test/STORY-064.profile-form.test.tsx",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2]
  ]
 ],
 [
  "apps/web/test/STORY-092.child-approval.test.tsx",
  [
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "apps/web/test/helpers/consent-text.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-064.create-profile-limits.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-064.create-profile.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-065.handover.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-088.delete-account.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-101.purge-undo-race.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 4]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-101.undo-text-version.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-101.withdraw-consent.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2],
   ["parental-a8bb4b97", "parental-fab506db", 4]
  ]
 ],
 [
  "backend/supabase/functions/tests/STORY-101.withdraw-read.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2]
  ]
 ],
 [
  "backend/supabase/functions/tests/helpers/storage.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-013_chart_eligibility.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-026_trends_counts.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-058_person_choice_more.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-058_rls_view.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-058_rls_view_documents.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-059_documents_backend.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-064_managed_profile.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 28],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-064_managed_visibility_security.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-064_profile_limits.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-088_consent_rows_go_with_person.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3],
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "backend/supabase/tests/STORY-088_managed_profiles_remain.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-092_child_document_insert.test.sql",
  [
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-092_parental_consent.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 5],
   ["parental-a8bb4b97", "parental-fab506db", 15]
  ]
 ],
 [
  "backend/supabase/tests/STORY-098_deletion_claims.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 2]
  ]
 ],
 [
  "backend/supabase/tests/STORY-100_handover_refusal.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 7],
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "backend/supabase/tests/STORY-100_refusal_keeps_managed_record.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_consent_current_text.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 5],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_recorder_followups.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 3]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_recorder_withdraw_after_leave.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdraw_activity_visibility.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdraw_backend.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdraw_hardening.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdraw_managed_consent.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3],
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdrawn_documents.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-101_withdrawn_profile_purge.test.sql",
  [
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "backend/supabase/tests/STORY-110_agree_again.test.sql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 6],
   ["parental-a8bb4b97", "parental-fab506db", 2]
  ]
 ],
 [
  "backend/supabase/tests/fixtures/rls_fixture.psql",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3],
   ["parental-a8bb4b97", "parental-fab506db", 3]
  ]
 ],
 [
  "e2e/support/seed-person-choice.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "e2e/support/seed-s5b.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1]
  ]
 ],
 [
  "e2e/support/seed-slice3.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 1],
   ["parental-a8bb4b97", "parental-fab506db", 1]
  ]
 ],
 [
  "ops/test/STORY-091.publish-consent-texts.test.ts",
  [
   ["family-0f3fc767", "family-dfeb4538", 1]
  ]
 ],
 [
  "ops/test/STORY-098.tombstone-replay.int.test.ts",
  [
   ["managed-7fd51e33", "managed-086e0dea", 3]
  ]
 ]
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  if (subs.every(([a]) => !text.includes(a))) { out.push([path, null, file]); continue; }
  for (const [a, b, n] of subs) {
    const found = text.split(a).length - 1;
    if (found !== n) { process.stderr.write(`${file}: expected "${a}" ${n} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
