#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-013), QA fast path: a scroll only (24 Dec 2026).
// STORY-120 made the person button two lines high on phones, so the trend chart stands 14 px lower at 320x640. The flow asserted the LDL point right after the chart appeared,
// without scrolling. It had not run with the taller button (runs 159058245081 and 159051923856 stopped at the step before). Not a seen failure. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-013-scroll-to-point.mjs --check
//   node docs/testing/s5-protected-amendments/amend-013-scroll-to-point.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-013-routing.yaml';
const old = `- assertVisible:
    id: trend-point-\${LDL_ID}
`;
const next = `- scrollUntilVisible:
    element:
      id: trend-point-\${LDL_ID}
    direction: DOWN
    timeout: 15000
- assertVisible:
    id: trend-point-\${LDL_ID}
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the point assertion is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
