#!/usr/bin/env node
// Edits to PROTECTED test files after CI run 2 of slice 3 (PR #13, run 50598062084, job `functions`: 226 of 233 passing), prepared by the qa-lead on 20 Dec 2026.
// All seven failures are test isolation, not code defects: a count over a whole table also saw the rows the shared world (buildWorld) and earlier tests left behind.
// Each count is now scoped to what the test itself made; no assertion is weakened (the L5 one is now stricter: exactly 20 more than before).
//   1. STORY-066.create-invite-security.int: L5 counts invites relative to the count before the 20 calls (the world's own six used invites are 26 - 20).
//   2. STORY-066.create-invite.int cell 13: restoreWorld (helpers/slice3.ts) also removes refused invites, which an earlier test of the file inserts (d5).
//   3. STORY-065.handover-email.int: "no handover invite was written" counts open ones (used_at is null); the world's two founders' bootstrap invites claim a profile and are used.
//   4. STORY-064.create-profile.int AC1: "no activity entry for creating a profile" ignores the 'join' and 'handover' entries buildWorld wrote (8 of them), not any other action.
//   5. STORY-100.save-about-you.int: the setup check "rows in every table" wrongly expected an invite_claims row after the join; redeem_invite deletes the claim (slice 2),
//      so that table (index 5) is 0 by design. The check skips it and prints the per-table counts in its message.
// Exact text replacements; each old text must occur exactly once in its file or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-ci-run-2.mjs --check
//   node docs/testing/s3-protected-amendments/amend-ci-run-2.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/functions/tests/';

const files = [
  {
    path: `${T}STORY-066.create-invite-security.int.test.ts`,
    edits: [
      {
        old: "    for (let i = 1; i <= 20; i++) {\n      const res = await create(w.O);\n      expect(res.status, `invite ${i}`).toBe(200);",
        new: "    const base = Number((await db.rows(`select count(*) from public.invites`))[0]![0]); // the world's own invites are already there\n    for (let i = 1; i <= 20; i++) {\n      const res = await create(w.O);\n      expect(res.status, `invite ${i}`).toBe(200);",
      },
      {
        old: "    expect(await db.rows(`select count(*) from public.invites`)).toEqual([['20']]);",
        new: "    expect(await db.rows(`select count(*) from public.invites`)).toEqual([[String(base + 20)]]);",
      },
    ],
  },
  {
    path: `${T}helpers/slice3.ts`,
    edits: [
      {
        old: "    delete from public.invites where used_at is null;",
        new: "    delete from public.invites where used_at is null or refused_reason is not null;",
      },
    ],
  },
  {
    path: `${T}STORY-065.handover-email.int.test.ts`,
    edits: [
      {
        old: "    expect(noEmail.status).toBe(400);\n    expect(await noEmail.json()).toEqual({ error: 'invalid_email' });\n    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null`)).toEqual([['0']]);",
        new: "    expect(noEmail.status).toBe(400);\n    expect(await noEmail.json()).toEqual({ error: 'invalid_email' });\n    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null and used_at is null`)).toEqual([['0']]);",
      },
      {
        old: "    expect((await handover(kid, 'a@example.test')).status).toBe(403);\n    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null`)).toEqual([['0']]);",
        new: "    expect((await handover(kid, 'a@example.test')).status).toBe(403);\n    expect(await db.rows(`select count(*) from public.invites where claim_profile_id is not null and used_at is null`)).toEqual([['0']]);",
      },
    ],
  },
  {
    path: `${T}STORY-064.create-profile.int.test.ts`,
    edits: [
      {
        old: "    expect(await db.rows(`select count(*) from public.activity_log`)).toEqual([['0']]);",
        new: "    expect(await db.rows(`select count(*) from public.activity_log where action not in ('join', 'handover')`)).toEqual([['0']]); // buildWorld's own join entries are there",
      },
    ],
  },
  {
    path: `${T}STORY-100.save-about-you.int.test.ts`,
    edits: [
      {
        old: "    expect((await traces(a)).every((c) => c >= 1)).toBe(true);",
        new: "    const t = await traces(a);\n    expect(t.filter((_, i) => i !== 5).every((c) => c >= 1), `rows per table: ${t.join(',')} (index 5, the invite claim, is deleted at redeem)`).toBe(true);",
      },
      {
        old: "    expect((await traces(a)).every((c) => c >= 1), 'setup: the joiner has rows everywhere').toBe(true);",
        new: "    const t = await traces(a);\n    expect(t.filter((_, i) => i !== 5).every((c) => c >= 1), `setup: the joiner has rows everywhere; per table: ${t.join(',')} (index 5, the invite claim, is deleted at redeem)`).toBe(true);",
      },
    ],
  },
];

let failed = false;
const out = [];
for (const f of files) {
  const abs = resolve(root, f.path);
  let text = readFileSync(abs, 'utf8');
  for (const e of f.edits) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${f.path}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 80))}\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  out.push({ abs, text, f });
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const o of out) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${o.f.path} (${o.f.edits.length} changes)\n`);
  if (!check) writeFileSync(o.abs, o.text);
}
process.stdout.write(check ? 'Found once each. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
