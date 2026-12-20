#!/usr/bin/env node
// Edits to the PROTECTED contract page docs/testing/SLICE3_ACCEPTANCE.md, prepared by the qa-lead on 20 Dec 2026, after compliance's answers
// (question 1 = B, question 5 accepted) and the screen tests (docs/testing/SLICE3_UI_CONTRACT.md). Exact text replacements; each old text must occur
// exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-doc.mjs --check    # verify only
//   node docs/testing/s3-protected-amendments/amend-doc.mjs            # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../SLICE3_ACCEPTANCE.md');
const check = process.argv.includes('--check');
const edits = [
  {
    old: 'A confirmed account never changes through this function (`already_saved`); editing details is a later story.',
    new: 'A confirmed account never changes through this function (`already_saved`); editing details is a later story. **Handover refusal (compliance, decision B, 20 Dec 2026):** when the own profile was handed over (it has a manager), the refusal deletes the account as above but DETACHES the profile: `account_id` null, the profile and its earlier `managed_adult` consent record exactly as they were, still visible, the typed date discarded and nothing about the refusal written to the profile, the log or the invite. Only a profile created at redeem for this account is deleted. Tests: `STORY-100_handover_refusal.test.sql`.',
  },
  {
    old: '## 6. UI contract (for the tests in section 12; contract (our design), the UI engineers may propose changes through qa-lead)',
    new: '## 6. UI contract (SUPERSEDED: the complete contract, with every prop, test id and string, is `docs/testing/SLICE3_UI_CONTRACT.md`; where the text below differs, that page wins, for example the under-18 button is "OK" on web and Android)',
  },
  {
    old: '**Recommend B**, with compliance confirming that discarding the typed date is enough. The tests pin only what is common to A and B (no trace of the account, the typed date stored nowhere) and do not pin the profile\'s fate.',
    new: '**Answered B by compliance on 20 Dec 2026**: detach the profile (`account_id` null), keep it and its earlier consent record exactly as they were and visible, delete the new account, discard the typed date, write nothing about the refusal to the profile, the log or the invite. Pinned in `STORY-100_handover_refusal.test.sql`.',
  },
  {
    old: 'Compliance to confirm; pinned in core and pgTAP.',
    new: 'Accepted by compliance on 20 Dec 2026. Pinned in core and pgTAP at 28 February and 1 March, and at 18:29:59 and 18:30:00 UTC, in `save_about_you` (`STORY-100_age_gate.test.sql`), `create_managed_profile` and handover `create_invite` (`STORY-100_handover_refusal.test.sql`).',
  },
  {
    old: '## 12. Next step: UI and end-to-end tests (not written in this run)',
    new: '## 12. Next step: end-to-end tests (the screen tests are written: `docs/testing/SLICE3_UI_CONTRACT.md`, 20 Dec 2026; the list below is what remains: the Playwright specs and Maestro flows, and `e2e/*/STORY-065-handover`)',
  },
];

let text = readFileSync(file, 'utf8');
let failed = false;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`FAIL: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
  text = text.replace(e.old, () => e.new);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
process.stdout.write(`${check ? 'ok  ' : 'edit'} docs/testing/SLICE3_ACCEPTANCE.md (${edits.length} changes)\n`);
if (!check) writeFileSync(file, text);
