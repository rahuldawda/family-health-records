#!/usr/bin/env node
// Amendment to PROTECTED STORY-028 tests (S5-B8), from the design review of PR #114 (23 Dec 2026, docs/design/reviews/s5-b8-summary.md on docs/design-a11-b9, finding 1). CHANGED ASSERTIONS: the qa-lead approves it.
// "None out of range" with a tick reassured when the app did not know (a value with no range, High values still waiting). The design-manager's words are "No High or Low results to show.", with no icon.
// Changed assertions:
//   apps/web/test/STORY-028.summary-slot.test.tsx     test "AC-4 ... none is High or Low": the words; the check icon is now asserted ABSENT
//   apps/mobile/test/STORY-028.summary-slot.test.tsx  the same
//   e2e/web/STORY-028-health-summary.spec.ts          the same
//   apps/web/test/STORY-028.summary-no-leak.test.ts   the no-literal-in-code scan also looks for the new sentence (the old one stays: stricter)
//   apps/mobile/test/STORY-028.summary-secure.test.ts the same
// Only words change besides these: a test title and two header comments that name the old words or icon.
//
//   node docs/testing/s5-protected-amendments/amend-b8-out-none-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-out-none-words.mjs
//   node ... --root <dir>     apply to another checkout (a scratch copy)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const OLD = 'None out of range';
const NEW = 'No High or Low results to show.';
const ICON = 'summary-out-none-icon-check';

// file -> [old, new, times it must occur]
const plan = {
  'apps/web/test/STORY-028.summary-slot.test.tsx': [
    [`summary-out-none-icon-check, summary-waiting-icon-pending_actions`, `summary-waiting-icon-pending_actions`, 1],
    [`'STORY-028 AC-4 "${OLD}" with a check icon when values exist`, `'STORY-028 AC-4 "${NEW}" with no icon when values exist`, 1],
    [`.toBe('${OLD}');\n    expect(idsOf(none)).toContain('${ICON}');`, `.toBe('${NEW}');\n    expect(idsOf(none)).not.toContain('${ICON}');`, 1],
    [`summary-out holds the cards or "${OLD}"`, `summary-out holds the cards or "${NEW}"`, 1],
  ],
  'apps/mobile/test/STORY-028.summary-slot.test.tsx': [
    [`summary-out-none-icon-check, summary-waiting-icon-pending_actions`, `summary-waiting-icon-pending_actions`, 1],
    [`'STORY-028 AC-4 "${OLD}" with its check icon when none is High or Low'`, `'STORY-028 AC-4 "${NEW}" with no icon when none is High or Low'`, 1],
    [`.toBe('${OLD}');\n    expect(idsOf(none)).toContain('${ICON}');`, `.toBe('${NEW}');\n    expect(idsOf(none)).not.toContain('${ICON}');`, 1],
  ],
  'e2e/web/STORY-028-health-summary.spec.ts': [
    [`test('STORY-028 "${OLD}" with the check icon shows`, `test('STORY-028 "${NEW}" shows with no icon`, 1],
    [`.toHaveText('${OLD}');\n  await expect(T(page, '${ICON}')).toBeAttached();`, `.toHaveText('${NEW}');\n  await expect(T(page, '${ICON}')).toHaveCount(0);`, 1],
  ],
  'apps/web/test/STORY-028.summary-no-leak.test.ts': [[`|${OLD}|`, `|${OLD}|No High or Low results to show\\.|`, 2]],
  'apps/mobile/test/STORY-028.summary-secure.test.ts': [[`|${OLD}|`, `|${OLD}|No High or Low results to show\\.|`, 1]],
};

const problems = [];
const out = [];
for (const [file, edits] of Object.entries(plan)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to, want] of edits) {
    const n = text.split(from).length - 1;
    if (n !== want) problems.push(`${file}: expected ${want} of ${JSON.stringify(from)}, found ${n}`);
    else text = text.split(from).join(to);
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
