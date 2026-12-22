#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), S5-A7, STORY-006 AC4. THIS CHANGES AN EXPECTED VALUE: THE QA-LEAD MUST APPROVE IT BEFORE IT IS APPLIED (requested by the team lead; not yet approved).
// Why: amend-006-optimise-either (21 Dec, qa-lead approved with conditions) lets e2e/mobile/STORY-006-optimise.yaml pass when the review of the fx21 scan says "saved as it was" (upload-not-optimised)
// instead of "Made smaller: X to Y". With that, the flow passes even if the on-device optimise step never shrinks anything, so STORY-006 AC4 ("the size before and after is shown") has no device proof.
// This script puts the original expectation back: the fx21 scan (fixtures/reports/fx21-scanned-pdf-no-text-layer) MUST show upload-made-smaller with the sizes line (text ${SIZES}); upload-not-optimised
// fails the flow. The harness (scripts/ci/s5a7-checks.sh, "a7_log_optimise_branch") logs the branch that the flow took, so a run before this is applied says whether it would pass.
// Risk to weigh before approving: run 50888034526 (300e877) showed the emulator saying "saved as it was" for fx21. If the Hermes optimise engine still cannot shrink fx21, the flow fails by design and the
// fix belongs in the engine (or the fixture), not in the test. Nothing else in the flow changes.
//
//   node docs/testing/s5-protected-amendments/amend-a7-optimise-must-shrink.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-optimise-must-shrink.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-006-optimise.yaml';
const old = `# the review of the fx21 scan says either how much smaller it is, or that it is saved as it was (the on-device optimise step may not make this file smaller): exactly one of the two
- runFlow:
    when:
      visible:
        id: upload-made-smaller
    commands:
      - assertVisible:
          id: upload-made-smaller
          text: \${SIZES}
- runFlow:
    when:
      notVisible:
        id: upload-made-smaller
    commands:
      - assertVisible:
          id: upload-not-optimised
`;
const neu = `# the review of the fx21 scan must say how much smaller it is (amend-a7-optimise-must-shrink): "saved as it was" (upload-not-optimised) fails the flow
- assertVisible:
    id: upload-made-smaller
    text: \${SIZES}
- assertNotVisible:
    id: upload-not-optimised
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
