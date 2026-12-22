#!/usr/bin/env node
// Harness amendment for S5-B5 (STORY-090), qa-lead, 21 Dec 2026, for the team lead to apply on the fast path (test data only; no assertion changes). Same method as docs/testing/s4-protected-amendments/amend-look-harness.mjs.
// Once the disclaimer gate exists, every account the older flows sign in with would meet "Please read" first. Instead of editing every seed and spec, `resetSql` (e2e/support/seed.ts, the one place every seed and spec
// starts from: seedFamily, scripts/ci/maestro-seed.ts and e2e/support/seed-slice3.ts all call it) gets one more test-only trigger, in the schema `e2e` (never in a migration, never deployed): an account created while
// the harness runs has already read the CURRENT published disclaimer, so the existing flows start on Home exactly as before. The version is not typed anywhere: the trigger reads the newest published
// `disclaimer` version from `consent_text_versions` at the moment the account is created (today `disclaimer-ca2e694a`, CONSENT_VERSIONS.disclaimer), and does nothing until one is published.
// The STORY-090 flows say when they need the step: the web spec clears the record of the person under test, the join test drops the trigger first (so the join must record the acknowledgement itself), and the
// Maestro seed removes the record of the one account (sister) that must meet the step. Three files:
//   e2e/support/seed.ts (the trigger), the STORY-090 web spec (join test), e2e/support/seed-disclaimer.ts (sister).
//
//   node docs/testing/s5-protected-amendments/amend-090-harness-acknowledges-disclaimer.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-harness-acknowledges-disclaimer.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const SEED = 'e2e/support/seed.ts';
const SPEC = ['e2e/web/STORY-090-disclaimer', 'onboarding.spec.ts'].join('-');
const MSEED = 'e2e/support/seed-disclaimer.ts';

const TRIGGER = [
  '  end $$;',
  '  -- STORY-090 (slice 5, S5-B5): test-only. An account created while the harness runs has already read the current disclaimer, so the older flows are not stopped by the "Please read" step.',
  '  -- The version is the newest published one at the time the account is created (nothing is typed here); until one is published (before the migration) the trigger writes nothing.',
  '  -- The STORY-090 specs and seeds clear or avoid this themselves.',
  '  do $$ begin',
  "    if to_regclass('public.consent_text_versions') is not null then",
  '      create schema if not exists e2e;',
  "      create or replace function e2e.acknowledge_disclaimer() returns trigger language plpgsql security definer set search_path = '' as $f$",
  '      declare v text;',
  '      begin',
  "        select t.text_version into v from public.consent_text_versions t where t.kind = 'disclaimer' and t.published_at <= now() order by t.published_at desc limit 1;",
  '        if v is not null then',
  "          insert into public.consent_records (account_id, kind, capacity, text_version, method) values (new.id, 'disclaimer', 'self', v, 'button');",
  '        end if;',
  '        return null;',
  '      end $f$;',
  '      drop trigger if exists e2e_acknowledge_disclaimer on public.accounts;',
  '      create trigger e2e_acknowledge_disclaimer after insert on public.accounts for each row execute function e2e.acknowledge_disclaimer();',
  '    end if;',
  '  end $$;`;',
].join('\n');

const edits = [
  { file: SEED, old: '  end $$;`;', new: TRIGGER },
  {
    file: SPEC,
    old: "  await allAcknowledgedExcept(db(), fam, []);\n  const token = await newInviteFor(db(), fam, { role: 'viewer' });",
    new: "  await allAcknowledgedExcept(db(), fam, []);\n  await db().exec('drop trigger if exists e2e_acknowledge_disclaimer on public.accounts');   // the harness would acknowledge the newcomer itself: here the join must do it\n  const token = await newInviteFor(db(), fam, { role: 'viewer' });",
  },
  {
    file: MSEED,
    old: "  for (const who of ['owner', 'sister', 'brother'] as const) {\n    if (who === 'sister' && !everyone) continue;\n    const u = ids.find((x) => x.email === IDENTITIES[who]!.email);\n    if (!u) throw new Error(`seed-owner-family did not create ${who}`);\n    await db.exec(acknowledgeSql(u.id));\n  }\n",
    new: "  // the harness trigger (resetSql in e2e/support/seed.ts) has already given every account the current acknowledgement; sister is the one who has not read it\n  if (!everyone) {\n    const sister = ids.find((x) => x.email === IDENTITIES.sister!.email);\n    if (!sister) throw new Error('seed-owner-family did not create sister');\n    await db.exec(`delete from public.consent_records where account_id = '${sister.id}' and kind = 'disclaimer'`);\n  }\n",
  },
];

const texts = new Map([SEED, SPEC, MSEED].map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
const bad = edits.filter((e) => texts.get(e.file).split(e.old).length - 1 !== 1);
if (bad.length) {
  for (const e of bad) process.stderr.write(`${e.file}: "${e.old.slice(0, 60).replace(/\n/g, ' ')}" is not found exactly once.\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
