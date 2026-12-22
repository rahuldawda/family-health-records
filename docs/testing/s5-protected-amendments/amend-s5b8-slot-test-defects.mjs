#!/usr/bin/env node
// Amendment to QA's S5-B8 tests (STORY-028), requested by the S5-B8 builder, 22 Dec 2026. Five defects in the tests themselves, each shown by running them against the contract's own ids:
//  1. packages/core/test/STORY-028.summary-api.test.ts: `RequestInfo` is a DOM type; core's tsconfig has no DOM lib, so `pnpm typecheck` fails. `Parameters<typeof fetch>[0]` is the same type without it.
//  2. apps/web/test/STORY-028.summary-slot.test.tsx, "ONE link or button; every inner text is hidden": `up.includes(card)` compares elements of two separate `parse` calls (`card` comes from `byId`,
//     `up` from `parse(html)`), so it is never true, `inner` is empty and the `>= 6` check cannot pass. Identity is the card's test id instead.
//  3. the same web file and apps/mobile/test/STORY-028.summary-slot.test.tsx, `only(...)`: it lists every id starting `summary-` and expects exactly the contract's table, but the same tests (web) and the
//     file headers (both) say the panels hold the icons `summary-waiting-icon-pending_actions` and `summary-offline-icon-cloud_off`. Both cannot hold; icon ids are not part of the state table, so `only` leaves ids
//     containing `-icon-` out.
//  4. e2e/web/STORY-028-health-summary.spec.ts, "None out of range": the test sets `ref_low = 30` on every value of the other person, whose second value is HGB 12.8 g/dL. 12.8 is below 30, so it is Low
//     (the report's own range decides, O5-B) and the section holds a card, as the build rightly shows. A lower bound of 1 puts every seeded value of that person in range.
//   node docs/testing/s5-protected-amendments/amend-s5b8-slot-test-defects.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s5b8-slot-test-defects.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const WEB = 'apps/web/test/STORY-028.summary-slot.test.tsx';
const MOB = 'apps/mobile/test/STORY-028.summary-slot.test.tsx';
const edits = [
  { file: 'packages/core/test/STORY-028.summary-api.test.ts', old: 'async (input: RequestInfo | URL, init?: RequestInit)', new: 'async (input: Parameters<typeof fetch>[0], init?: RequestInit)' },
  { file: WEB, old: '.filter(({ el, up }) => up.includes(card) && /^summary-', new: ".filter(({ el, up }) => up.some((e) => e.attrs['data-testid'] === 'summary-card-LDL_C') && /^summary-" },
  { file: WEB, old: 'up.slice(up.indexOf(card) + 1)', new: "up.slice(up.findIndex((e) => e.attrs['data-testid'] === 'summary-card-LDL_C') + 1)" },
  { file: WEB, old: "summaryIds(h).filter((i) => !i.startsWith('summary-out-title') && !i.startsWith('summary-latest-title'))", new: "summaryIds(h).filter((i) => !i.startsWith('summary-out-title') && !i.startsWith('summary-latest-title') && !i.includes('-icon-'))" },
  { file: MOB, old: 'expect(summaryIds(h)).toEqual(ids); return h; };', new: "expect(summaryIds(h).filter((i) => !i.includes('-icon-'))).toEqual(ids); return h; };" },
  { file: 'e2e/web/STORY-028-health-summary.spec.ts', old: "set flag = null, ref_low = 30, ref_high = 9999 where profile_id = '${w.people.other}'", new: "set flag = null, ref_low = 1, ref_high = 9999 where profile_id = '${w.people.other}'" },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
let bad = false;
for (const e of edits) {
  const n = texts.get(e.file).split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once: ${e.old.slice(0, 60)}\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: each of the ${edits.length} old texts is found exactly once\n`); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const f of files) { writeFileSync(resolve(root, f), texts.get(f)); process.stdout.write(`amended ${f}\n`); }
