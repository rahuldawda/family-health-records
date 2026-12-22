#!/usr/bin/env node
// Amendment to the Maestro harness check `assert-joined` (scripts/ci/maestro-seed.ts, run by scripts/ci/assert-joined.sh after the STORY-091 consent flow), qa-lead, 22 Dec 2026, for the team lead to apply on the fast
// path (scoping only; the expected 2 is unchanged). With E2E_ACK_DISCLAIMER on for the Maestro harness (amend-090-harness-trigger-scope.mjs) the seeded account also holds its `disclaimer` record, which is not
// consent (security ruling), so the check printed "unexpected state: consent records=3 (want 2)". The count of "consent records" now counts consent kinds only; the next counter (consent records of the right kind and
// text version, expected 2) already names its kinds and is untouched. The other Maestro-side consent counts were checked: `seed-joined` counts privacy_notice rows only, and `assert-no-rows` (countsSql in
// e2e/support/seed.ts) expects zero rows for a declined invite, where no account exists, so no disclaimer row can exist either.
//
//   node docs/testing/s5-protected-amendments/amend-090-maestro-consent-count.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-maestro-consent-count.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'scripts/ci/maestro-seed.ts';

const OLD = "    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}'),\n    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}'\n";
const NEW = "    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}' and c.kind <> 'disclaimer'),\n    (select count(*) from public.consent_records c join auth.users u on u.id = c.account_id where u.email = '${arg}'\n";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
