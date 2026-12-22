#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (qa-lead, 21 Dec 2026), #92: on an offline COLD start the phone knows only the names of the saved cards (security R4.1, compliance 12b), so a relative whose card is not saved
// cannot be a named row. Team-lead decision: the list shows the saved cards plus ONE generic, unnamed row ("Other cards", "Available when online"), test id ec-others-offline; named "Available when online" rows exist only
// while the family list is in memory (a warm offline). The offline flow cold-starts the app, so it now expects the generic row, no row for the relative, and the relative's name nowhere. Env gains OTHER_NAME.
// The unit contract for the plan and the row is in the new tests packages/core/test/STORY-051.emergency-cold-start.test.ts and apps/mobile/test/STORY-051.emergency-cold-start.test.tsx; the existing unit tests (warm offline)
// stay as they are.
//
//   node docs/testing/s5-protected-amendments/amend-b3-cold-start-others.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-cold-start-others.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-051-emergency-card-offline.yaml';
const edits = [
  ['the card of a person who is not managed is "Available when online" and is not shown; a managed person\'s card opens.', 'the cards that are not saved are one generic row "Other cards, Available when online" and nobody is named; a managed person\'s card opens.'],
  ['and the family has OTHER_ID with a card she does not manage).', 'and the family has OTHER_ID, named OTHER_NAME, with a card she does not manage and that is not saved on the phone).'],
  ['# the person who is not managed: the words, and the row cannot be opened\n- assertVisible:\n    id: ec-person-${OTHER_ID}-offline\n- assertVisible: "Available when online"\n- tapOn:\n    id: ec-person-${OTHER_ID}\n- assertNotVisible:\n    id: ec-card\n',
   '# cold start: the cards that are not saved are ONE row with no name; the relative has no row and is not named anywhere\n- assertVisible:\n    id: ec-others-offline\n- assertVisible: "Available when online"\n- assertNotVisible:\n    id: ec-person-${OTHER_ID}\n- assertNotVisible:\n    id: ec-person-${OTHER_ID}-offline\n- assertNotVisible: ${OTHER_NAME}\n- tapOn:\n    id: ec-others-offline\n- assertNotVisible:\n    id: ec-card\n'],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
