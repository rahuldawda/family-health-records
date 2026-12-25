#!/usr/bin/env node
// The SEARCH for the "Values to check" card in two PROTECTED Android flows (OD-046, 25 Dec 2026; fast path: no assertion is changed or dropped).
//   Job 160152871051 (android records, 200% text, 320x640): from the end of the summary the flow searched UP for the card's count. One fast swipe went from below the card to the top of Home, where the card
//   starts just under the fold; a search upwards cannot come back down, so it swiped at the top until its 120 s were over. The screen was right: card first, "1 value to check".
//   Now both flows go to the title of Home (the top, which a swipe cannot pass) and search DOWN at the normal speed.
//   - STORY-028-health-summary.yaml: a search down from the top would also find a card that stood after the results, so the order is now proved from the card: the summary's first heading is below it.
//   - STORY-117-auto-accept.yaml: the order was already proved that way; only the way back to the card changes.
//
//   node docs/testing/s5-protected-amendments/amend-od046-card-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-od046-card-scroll.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../../..');

const TO_TOP = `# first to the title of Home: a search upwards for the card itself can swipe past it, and then never comes back down (job 160152871051)
- scrollUntilVisible:
    element:
      id: home-title
    direction: UP
    speed: 90
    timeout: 120000
`;

export const EDITS = {
  'e2e/mobile/STORY-028-health-summary.yaml': [
    [
      `# OD-046: the card stands above the results
- scrollUntilVisible:
    element:
      id: review-card-count
    direction: UP
    speed: 90
    timeout: 120000
`,
      `${TO_TOP}- scrollUntilVisible:
    element:
      id: review-card-count
    direction: DOWN
    timeout: 120000
`,
    ],
    [
      `- scrollUntilVisible:
    element:
      id: review-card-check
    direction: DOWN
    timeout: 120000
`,
      `- scrollUntilVisible:
    element:
      id: review-card-check
    direction: DOWN
    timeout: 120000
# OD-046: the card stands above the results. From the card a search downwards reaches the summary's first heading; it could not if the card came after the results
- scrollUntilVisible:
    element:
      id: summary-out-title
    direction: DOWN
    timeout: 60000
`,
    ],
  ],
  'e2e/mobile/STORY-117-auto-accept.yaml': [
    [
      `- scrollUntilVisible:
    element:
      id: review-card-check
    direction: UP
    timeout: 60000
`,
      `${TO_TOP}- scrollUntilVisible:
    element:
      id: review-card-check
    direction: DOWN
    timeout: 60000
`,
    ],
  ],
};

/** The new text of each file; throws on the first old text not found exactly once. */
export function amended(root = ROOT) {
  return Object.fromEntries(Object.entries(EDITS).map(([file, edits]) => {
    let text = readFileSync(resolve(root, file), 'utf8');
    for (const [from, to] of edits) {
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${file}: expected the old text exactly once, found ${n}: ${from.slice(0, 60)}`);
      text = text.replace(from, () => to);
    }
    return [file, text];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files;
  try { files = amended(); } catch (e) { process.stderr.write(`${e.message}\nNothing was changed.\n`); process.exit(1); }
  if (process.argv.includes('--check')) { process.stdout.write(`ok: ${Object.values(EDITS).flat().length} old texts, each found exactly once\n`); process.exit(0); }
  for (const [file, text] of Object.entries(files)) { writeFileSync(resolve(ROOT, file), text); process.stdout.write(`amended ${file}\n`); }
}
