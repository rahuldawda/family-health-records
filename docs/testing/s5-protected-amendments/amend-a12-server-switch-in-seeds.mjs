#!/usr/bin/env node
// Changes TWO of the qa-lead's STORY-108 e2e files (S5-A12, OD-036). NEEDS THE QA-LEAD. SETUP, and one ADDED case; no assertion changes.
// Why: the device switch now ships ON (thresholds.json) and the server switch is the one real switch, so the runs that prove "on" must turn the server switch on in their own setup.
//  Web: e2e/web/STORY-108-save-values.spec.ts turns it on before each test and off after. Its AC-4 also presses Back after "Yes" (S5-A11 holds the answer until then: a wait fix).
// (The server-off web case is e2e/web/STORY-108-server-off.spec.ts.)
//  Android: e2e/mobile/STORY-108-save-values.sh already turns it on; a third run is ADDED with it off, where every stored row must be `pending` and the flow takes its existing
//  "waiting" branch (no "in Trends" line).
// Each old text is found exactly once or nothing is written.
//
//   node docs/testing/s5-protected-amendments/amend-a12-server-switch-in-seeds.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-server-switch-in-seeds.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const WEB = 'e2e/web/STORY-108-save-values.spec.ts';
const SH = 'e2e/mobile/STORY-108-save-values.sh';
const edits = [
  { file: WEB,
    old: "test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), ['member', 'viewer']); });\n",
    neu: "// the device ships with auto-accept on; the server switch is the real one (OD-036): on for these tests, and left off for the specs that follow\ntest.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); fam = await seedFamily(db(), ['member', 'viewer']); await db().exec('update app.settings set auto_accept_enabled = true'); });\ntest.afterEach(async () => { await db().exec('update app.settings set auto_accept_enabled = false'); });\n" },
  // S5-A11 holds an answer until the person leaves or the notice ends: the test leaves with Back, as STORY-014 AC-2 does (a wait fix)
  { file: WEB, old: "  await T(page, 'review-yes').click();\n", neu: "  await T(page, 'review-yes').click();\n  await T(page, 'review-check-back').click();\n" },
  { file: SH, old: 'for look in standard calm; do\n', neu: 'DEVICE=$SURE\nfor look in standard calm server-off; do\n  SURE=$DEVICE\n' },
  { file: SH, old: '  $PSQL -q -c "update app.settings set auto_accept_enabled = true"\n',
    neu: '  if [ "$look" = server-off ]; then\n    SURE=pending\n    $PSQL -q -c "update app.settings set auto_accept_enabled = false"\n  else\n    $PSQL -q -c "update app.settings set auto_accept_enabled = true"\n  fi\n' },
];

const texts = new Map();
for (const e of edits) {
  const text = texts.get(e.file) ?? readFileSync(resolve(root, e.file), 'utf8');
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n} (${e.old.slice(0, 60)}). Nothing was changed.\n`); process.exit(1); }
  texts.set(e.file, text.replace(e.old, () => e.neu));
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${texts.size} files (${edits.length} edits)\n`);
