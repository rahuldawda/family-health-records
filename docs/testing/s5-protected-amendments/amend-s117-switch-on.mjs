#!/usr/bin/env node
// Amendment for STORY-117 (branch feat/story-117-switch-on; backend-engineer, 25 Dec 2026). EVERY edit CHANGES AN ASSERTION, for the qa-lead to judge.
// Edits 1-3 (pgTAP): migration 20261222110000 turns the server switch ON, so "the switch is off after the migrations" becomes "on". The off state stays tested: the 059 block turns the
//   switch off itself, as before, and STORY-117_auto_accept_on.test.sql tests off and on again.
// Edits 4-6 (golden, OD-040): the owner's floor of 120 of 160 becomes one floor per platform, web 107 and Android 102, "none wrong" unchanged. With the switch on, the gate is no longer behind
//   FHR_AUTO_ACCEPT_GATE=1: it runs in every golden run (web) and every unit run (Android).
//
//   node docs/testing/s5-protected-amendments/amend-s117-switch-on.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s117-switch-on.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const header = (today) => [
  `// THIS TEST ONLY GUARDS AGAINST A FALL. ${today} is what the app path accepted on 24 Dec 2026; it is not a floor anyone agreed. The owner's floor of 120 of 160 (OD-027, OD-036) stands,
// is NOT MET on the app path, and BLOCKS switching auto-accept on. A green run here says nothing about that floor. The floor is checked for the switch by the same file run with
// FHR_AUTO_ACCEPT_GATE=1 (docs/testing/RELEASE_GATES.md G28). Raise TODAY when the count rises; never lower it or OWNER_FLOOR.`,
  `// The owner's floor on the app path (OD-040, in place of 120 of 160): web 107 and Android 102 of the 160 expected values, none wrong. The server switch is on (STORY-117), so the
// gate (docs/testing/RELEASE_GATES.md G28) runs every time. Raise TODAY and OWNER_FLOOR only; never lower either.`,
];
const gate = (app, key) => [
  `  // the switch gate (RELEASE_GATES G28): registered only when asked for, so a pull request is neither red nor shows a skipped test
  if (process.env.FHR_AUTO_ACCEPT_GATE === '1') {
    it(\`STORY-117 AUTO-ACCEPT SWITCH GATE the ${app} app accepts at least \${OWNER_FLOOR} of 160 (OD-027, OD-036)\`, async () => {
      const m = await measured();
      expect(m.accepted, \`\${m.accepted} of \${m.expected}\`).toBeGreaterThanOrEqual(OWNER_FLOOR);
    }, 120_000);
  }
`,
  `  // the switch gate (RELEASE_GATES G28)
  it(\`STORY-117 AUTO-ACCEPT SWITCH GATE the ${app} app accepts at least \${OWNER_FLOOR.${key}} of 160 (OD-040)\`, async () => {
    const m = await measured();
    expect(m.accepted, \`\${m.accepted} of \${m.expected}\`).toBeGreaterThanOrEqual(OWNER_FLOOR.${key});
  }, 120_000);
`,
];
const title = ["(guards a fall only: the owner's ${OWNER_FLOOR} of 160 is not met and blocks the switch)", '(guards a fall)'];

const files = {
  'backend/supabase/tests/STORY-013_auto_accept_server.test.sql': [[
    "false, 'STORY-013 setup: the switch is off after migration 20261222080000');",
    "true, 'STORY-013 setup: the switch is on after migration 20261222110000');",
  ]],
  'backend/supabase/tests/STORY-108_value_insert_checks.test.sql': [[
    "false, 'STORY-108 auto-accept ships off until the owner has answered');",
    "true, 'STORY-117 OD-040 the switch is on after migration 20261222110000');",
  ]],
  'backend/supabase/tests/STORY-059_edit_hardening.test.sql': [[
    "'false', 'STORY-059 P-M1: after migration 20261222080000 the stored switch is off');",
    "'true', 'STORY-059 P-M1: after migration 20261222110000 the stored switch is on');",
  ]],
  'packages/core/test/golden/app-path.ts': [[
    `/** The owner's floor (OD-027, OD-036): of the 160 expected values of the synthetic digital fixtures. Never lowered. */
export const OWNER_FLOOR = 120;`,
    `/** The owner's floor per platform (OD-040): of the 160 expected values of the synthetic digital fixtures. Only ever raised (OD-006). */
export const OWNER_FLOOR = { web: 107, android: 102 } as const;`,
  ]],
  'packages/core/test/golden/STORY-117.auto-accept-app-path.test.ts': [header(107), title, gate('web', 'web')],
  'apps/mobile/test/STORY-117.auto-accept-app-path.test.ts': [header(102), title, gate('Android', 'android')],
};

const out = {};
let bad = false;
let count = 0;
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
    text = text.replace(from, () => to);
    count++;
  }
  out[file] = text;
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${count} old texts, each found exactly once, in ${Object.keys(files).length} files\n`); process.exit(0); }
for (const [file, text] of Object.entries(out)) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${Object.keys(files).length} files\n`);
