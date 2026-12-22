#!/usr/bin/env node
// Amendment to a PROTECTED test (apps/mobile/test/STORY-074.range-status.test.tsx, STORY-074 AC1), qa-lead, 21 Dec 2026, for the team lead to apply (fast path; a selector fix to match the UI contract).
// Why: four cases (it.each over the four states) read `data-state` from the root. A React Native component cannot emit a `data-*` attribute and the approved stub (rn-stub-s4.tsx) would drop it, so no correct Android
// component can pass. The contract (docs/design/contracts/S5-B6.md section 3) says tests use the inner ids and does not rely on `data-status`. The state shown is now read from the icon id of that state,
// `<testId>-icon-<iconName>`: the icon of the state is present AND the icons of the other three states are absent, which says which state is drawn and no other. Every assertion about the state stays and gets stronger.
//
//   node docs/testing/s5-protected-amendments/amend-074-mobile-state-by-icon.mjs --check
//   node docs/testing/s5-protected-amendments/amend-074-mobile-state-by-icon.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-074.range-status.test.tsx';

const OLD = "    expect(byId(html, 'range-status')!.attrs['data-state']).toBe(state);\n";
const NEW = `    // the state drawn is read from the icon ids of the contract (<testId>-icon-<iconName>): its own icon is there and the icons of the other three states are not
    for (const other of RANGE_STATES) {
      const id = \`range-status-icon-\${rangeStatusSpec(other).icon}\`;
      if (other === state) expect(idsOf(html)).toContain(id);
      else expect(idsOf(html)).not.toContain(id);
    }
`;
const OLD_HEAD = '(aria-label = rangeStatusLabel(...), data-state = the state drawn)';
const NEW_HEAD = '(aria-label = rangeStatusLabel(...); the state drawn is read from the icon id)';

const text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
for (const [o, name] of [[OLD, 'the data-state assertion'], [OLD_HEAD, 'the header comment']]) {
  const n = text.split(o).length - 1;
  if (n !== 1) problems.push(`${name} occurs ${n} times, not once`);
}
if (problems.length) { process.stderr.write(`${file}: ${problems.join('; ')}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: both old texts are found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW).replace(OLD_HEAD, () => NEW_HEAD));
process.stdout.write(`amended ${file}\n`);
