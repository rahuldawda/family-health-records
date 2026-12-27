#!/usr/bin/env node
// TEST DATA in two PROTECTED database tests (27 Dec 2026; fast path: no assertion is changed or dropped).
//   Both make invites that must still be open when a function is called with the real clock, and gave them a fixed expiry, 26 Dec 2026 10:00 UTC. From that moment the database rightly treats them as expired and the
//   tests fail (nightly 52018224011, job 160836476475). Now they expire 7 days from the run, the real life of an invite.
//   - STORY-065_handover_email.test.sql: `exp-live`, read after a clean-up at now() + 4 minutes.
//   - STORY-086_invite_only.test.sql: `tok-live`, asked for by the sign-up hook; and `tok-used`, which is to be refused because it was used, not because it is old.
//   The calls with a fixed clock (19 Dec 2026) read the same as before: these invites are not expired then either.
//
//   node docs/testing/s5-protected-amendments/amend-s2-s3-invite-dates.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s2-s3-invite-dates.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../../..');

export const EDITS = {
  'backend/supabase/tests/STORY-065_handover_email.test.sql': [
    [
      `'2026-12-19 10:00:00+00', '2026-12-26 10:00:00+00', pg_temp.e('live@example.test'));`,
      `'2026-12-19 10:00:00+00', now() + interval '7 days', pg_temp.e('live@example.test'));`,
    ],
  ],
  'backend/supabase/tests/STORY-086_invite_only.test.sql': [
    [
      `sha256(convert_to('tok-live', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),`,
      `sha256(convert_to('tok-live', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days'),`,
    ],
    [
      `sha256(convert_to('tok-used', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),`,
      `sha256(convert_to('tok-used', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days'),`,
    ],
  ],
};

/** The new text of each file; throws on the first old text not found exactly once. */
export function amended(root = ROOT) {
  return Object.fromEntries(Object.entries(EDITS).map(([file, edits]) => {
    let text = readFileSync(resolve(root, file), 'utf8');
    for (const [from, to] of edits) {
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${file}: expected the old text exactly once, found ${n}: ${from.slice(0, 60)}`);
      text = text.replace(from, () => to);
    }
    return [file, text];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files;
  try { files = amended(); } catch (e) { process.stderr.write(`${e.message}\nNothing was changed.\n`); process.exit(1); }
  if (process.argv.includes('--check')) { process.stdout.write(`ok: ${Object.values(EDITS).flat().length} old texts, each found exactly once\n`); process.exit(0); }
  for (const [file, text] of Object.entries(files)) { writeFileSync(resolve(ROOT, file), text); process.stdout.write(`amended ${file}\n`); }
}
