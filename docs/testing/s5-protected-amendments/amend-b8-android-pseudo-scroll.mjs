#!/usr/bin/env node
// Amendment to a PROTECTED Maestro flow (STORY-093), after PR #114 (run 51297504560, job 158474416802). A SCROLL ONLY, plus one assertion repeated. With the health summary on Home (S5-B8), the "2 pages" line
// sits below the fold in the longer en-XA text at 320x640, so "assert home-pages is visible" failed although the line was there and accented. The flow now scrolls to it first. The earlier
// `assertNotVisible: "2 pages"` ran while the line was off screen and so could not fail: it is asserted again once the line is in view. Every other assertion is unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-b8-android-pseudo-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-android-pseudo-scroll.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-093-pseudo-locale.yaml';

const old = `- assertVisible:
    id: home-pages
    text: ".*[\\\\u00C0-\\\\u024F].*"
`;
const neu = `# the summary above it arrives after Home does and pushes this line below the fold: wait for the summary (no reports for this person), then scroll to the line
- extendedWaitUntil:
    visible:
      id: summary-empty
    timeout: 30000
    optional: true
- scrollUntilVisible:
    element:
      id: home-pages
    direction: DOWN
    timeout: 20000
${old}- assertNotVisible: "2 pages"
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
