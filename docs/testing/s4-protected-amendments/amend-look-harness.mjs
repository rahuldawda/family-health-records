#!/usr/bin/env node
// Slice 4 harness amendment for S4-1 (STORY-072), approved by the team lead 20 Dec 2026, prepared by the qa-lead.
// From S4-1 on, every account that has not chosen a look meets CM-1 after FS-1. Instead of editing about twenty places in the slice 2 and 3 specs and flows,
// the e2e database gets one test-only trigger: an account created while the harness is running counts as having chosen (ui_mode_chosen_at = now()), so the
// existing flows start past CM-1 exactly as before. The S4-1, S4-2 and S4-4 specs that need the unchosen state say so themselves (unchooseLookSql in
// e2e/web/support/look.ts). The trigger lives in its own schema `e2e` (never in a migration, never deployed: only `resetSql` creates it, in the local and CI test database)
// and only exists once the migration that adds the column has been applied, so the same harness runs before and after S4-1.
// No assertion in any test is changed. One edit, one file:
//
//   node docs/testing/s4-protected-amendments/amend-look-harness.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-look-harness.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/support/seed.ts';
const edits = [
  {
    old: "  do $$ begin if to_regclass('public.rate_limit_hits') is not null then delete from public.rate_limit_hits; end if; end $$;`;",
    new: [
      "  do $$ begin if to_regclass('public.rate_limit_hits') is not null then delete from public.rate_limit_hits; end if; end $$;",
      "  -- STORY-072 (slice 4): test-only. An account created while the harness runs has already chosen a look, so the older flows are not stopped by CM-1.",
      "  -- Only after the migration that adds accounts.ui_mode_chosen_at; the STORY-072, 073 and 101 specs reset the column themselves.",
      "  do $$ begin",
      "    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at') then",
      "      create schema if not exists e2e;",
      "      create or replace function e2e.choose_look() returns trigger language plpgsql as $f$ begin new.ui_mode_chosen_at := coalesce(new.ui_mode_chosen_at, now()); return new; end $f$;",
      "      drop trigger if exists e2e_choose_look on public.accounts;",
      "      create trigger e2e_choose_look before insert on public.accounts for each row execute function e2e.choose_look();",
      "    end if;",
      "  end $$;`;",
    ].join('\n'),
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
