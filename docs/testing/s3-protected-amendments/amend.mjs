#!/usr/bin/env node
// Slice 3 amendments to PROTECTED slice 2 test files (S3-Q8 option A, team lead, 20 Dec 2026), prepared by the qa-lead.
// STORY-100's age gate makes app.my_group_id() null until FS-1 is saved, so the slice 2 seeds and flows must confirm an adult date of birth
// and pass FS-1. This script applies exact text replacements and nothing else. Each `old` must occur exactly once or the script stops
// and changes nothing.
//
//   node docs/testing/s3-protected-amendments/amend.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
//
// Apply it in PR 3 only, together with the migration that adds accounts.age_confirmed_at: before that migration the seeds below would fail.
// Rationale and the list of files: docs/testing/SLICE3_ACCEPTANCE.md section 9.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const SUB = 'e2e/web/support/app.ts';
const edits = [
  // ---- pgTAP: the consent-record seeds (the only slice 2 pgTAP file whose positive controls need the gate open)
  {
    file: 'backend/supabase/tests/STORY-091_consent_record.test.sql',
    old: "reset role;\nselect is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC4 exactly two consent records');",
    new: "reset role;\n-- STORY-100 (slice 3, S3-Q8 option A): every account in this test has confirmed an adult date of birth, so the age gate is open for the checks below\nupdate public.profiles set date_of_birth = '1980-01-01' where account_id is not null;\nupdate public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00';\nselect is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC4 exactly two consent records');",
  },
  // ---- shared seed: the seeded owner is confirmed, and joined members can be confirmed by SQL
  {
    file: 'e2e/support/seed.ts',
    old: "  insert into public.accounts (id, display_name) values ('${IDS.owner}', '${FAMILY.ownerDisplayName}');",
    new: "  insert into public.accounts (id, display_name, age_confirmed_at) values ('${IDS.owner}', '${FAMILY.ownerDisplayName}', now());",
  },
  {
    file: 'e2e/support/seed.ts',
    old: "  insert into public.profiles (id, group_id, account_id, full_name) values ('${IDS.ownerProfile}', '${IDS.group}', '${IDS.owner}', '${FAMILY.ownerDisplayName}');",
    new: "  insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('${IDS.ownerProfile}', '${IDS.group}', '${IDS.owner}', '${FAMILY.ownerDisplayName}', '1975-04-01');",
  },
  {
    file: 'e2e/support/seed.ts',
    old: '/** Counts of the rows STORY-091 AC3 says must not exist before consent.',
    new: "/** STORY-100: a joined member who has already done FS-1 (the harness seeds members that way; the flows that test FS-1 itself do not). */\nexport const confirmAboutYouSql = (accountId: string) => `\n  update public.profiles set date_of_birth = '1980-01-15' where account_id = '${accountId}';\n  update public.accounts set age_confirmed_at = now() where id = '${accountId}';`;\n\n/** Counts of the rows STORY-091 AC3 says must not exist before consent.",
  },
  {
    file: 'e2e/support/flow.ts',
    old: "import { TEXT_VERSIONS, countsSql, randomToken, resetSql, seedFamilySql, seedInviteSql, type Db, type InviteSeed } from './seed.ts';",
    new: "import { TEXT_VERSIONS, confirmAboutYouSql, countsSql, randomToken, resetSql, seedFamilySql, seedInviteSql, type Db, type InviteSeed } from './seed.ts';",
  },
  {
    file: 'e2e/support/flow.ts',
    old: "  if (r.status !== 200) throw new Error(`redeem-invite answered ${r.status}`);\n  return { accessToken: session.access_token",
    new: "  if (r.status !== 200) throw new Error(`redeem-invite answered ${r.status}`);\n  await db.exec(confirmAboutYouSql(session.user.id)); // STORY-100: the harness's members have already done FS-1\n  return { accessToken: session.access_token",
  },
  // ---- Playwright: FS-1 step shared by the specs that join through the UI
  {
    file: SUB,
    old: "export const inviteUrl = (token: string) => `/join#t=${token}`;",
    new: `export const inviteUrl = (token: string) => \`/join#t=\${token}\`;

/** STORY-100 FS-1 "About you": the first screen after joining. The name is prefilled by the app; this types a date of birth of an adult (default 12 3 1980)
 *  and presses Continue. With \`keyboard: true\` it uses focus and Enter only (the keyboard-only spec). Test ids: SLICE3_ACCEPTANCE.md section 6. */
export async function completeAboutYou(page: Page, o: { day?: string; month?: string; year?: string; keyboard?: boolean } = {}): Promise<void> {
  await expect(page.getByTestId('about-you-title')).toBeVisible();
  const parts: Array<[string, string]> = [['about-day', o.day ?? '12'], ['about-month', o.month ?? '3'], ['about-year', o.year ?? '1980']];
  for (const [id, value] of parts) {
    const box = page.getByTestId(id);
    if (o.keyboard) await box.focus();
    await box.fill(value);
  }
  const go = page.getByTestId('about-continue');
  await expect(go).not.toHaveAttribute('aria-disabled', 'true');
  if (o.keyboard) { await go.focus(); await page.keyboard.press('Enter'); } else await go.click();
}`,
  },
  {
    file: 'e2e/web/STORY-067-accept-invite.spec.ts',
    old: "import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
    new: "import { completeAboutYou, db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
  },
  {
    file: 'e2e/web/STORY-067-accept-invite.spec.ts',
    old: "  await page.getByTestId('consent-acknowledge').click();\n}",
    new: "  await page.getByTestId('consent-acknowledge').click();\n  await completeAboutYou(page); // STORY-100: FS-1 comes first after joining\n}",
  },
  {
    file: 'e2e/web/STORY-091-consent.spec.ts',
    old: "import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
    new: "import { completeAboutYou, db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
  },
  {
    file: 'e2e/web/STORY-091-consent.spec.ts',
    old: "    await page.getByTestId('consent-acknowledge').click();\n    await expect(page.getByTestId('home-title')).toBeVisible();\n    expect(google.calls()).toBe(1);",
    new: "    await page.getByTestId('consent-acknowledge').click();\n    await completeAboutYou(page); // STORY-100: FS-1 comes first after joining\n    await expect(page.getByTestId('home-title')).toBeVisible();\n    expect(google.calls()).toBe(1);",
  },
  {
    file: 'e2e/web/STORY-091-keyboard.spec.ts',
    old: "import { db, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
    new: "import { completeAboutYou, db, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';",
  },
  {
    file: 'e2e/web/STORY-091-keyboard.spec.ts',
    old: "    await tabTo(page, 'consent-acknowledge');\n    await page.keyboard.press('Enter');\n    await expect(page.getByTestId('home-title')).toBeVisible();",
    new: "    await tabTo(page, 'consent-acknowledge');\n    await page.keyboard.press('Enter');\n    await completeAboutYou(page, { keyboard: true }); // STORY-100: FS-1 comes first after joining\n    await expect(page.getByTestId('home-title')).toBeVisible();",
  },
  // ---- Maestro: FS-1 as a sub-flow (new file e2e/mobile/subflows/about-you.yaml, not protected) after the two flows that join through the UI
  {
    file: 'e2e/mobile/STORY-067-accept-invite.yaml',
    old: "- tapOn:\n    id: consent-acknowledge\n# Google (stand-in) -> claim -> hook -> redeem -> in the family\n",
    new: "- tapOn:\n    id: consent-acknowledge\n# Google (stand-in) -> claim -> hook -> redeem -> FS-1 About you (STORY-100) -> in the family\n- runFlow: subflows/about-you.yaml\n",
  },
  {
    file: 'e2e/mobile/STORY-091-consent.yaml',
    old: "- tapOn:\n    id: consent-acknowledge\n- assertVisible:\n    id: home-title",
    new: "- tapOn:\n    id: consent-acknowledge\n- runFlow: subflows/about-you.yaml # STORY-100: FS-1 comes first after joining\n- assertVisible:\n    id: home-title",
  },
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} change${n > 1 ? 's' : ''})\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found exactly once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
