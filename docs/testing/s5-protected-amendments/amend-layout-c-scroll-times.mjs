#!/usr/bin/env node
// Amendment to PROTECTED flows (STORY-026, STORY-027, STORY-028), QA fast path: scroll time limits only (24 Dec 2026).
// Layout C made the cards on Calm Home and in the Trends lists taller. The one search measured there (the Calm footer) made 13 swipes in 30 s and
// stopped about 160 px short. The other searches that can cross much of those pages get 60 s before one of them runs out the same way. A limit is only
// an upper bound: a search that finds its element takes as long as before. Default speed stays. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-layout-c-scroll-times.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-scroll-times.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const flow = (name) => `e2e/mobile/${name}.yaml`;
// [element id, direction, the time limit it has now, how many times the flow has this search]
const edits = {
  [flow('STORY-028-health-summary-calm')]: [
    ['summary-value-${LATEST_CODE}', 'DOWN', 30000, 1],
    ['home-emergency', 'UP', 30000, 1],
    ['summary-out-more', 'DOWN', 30000, 1],
    ['summary-card-${MANY_OUT_HIDDEN_CODE}', 'DOWN', 30000, 1],
  ],
  [flow('STORY-026-trend-chart-calm')]: [
    ['trends-more', 'DOWN', 15000, 2],
    ['trends-preset-cholesterol', 'UP', 15000, 1],
    ['trends-title', 'UP', 30000, 1],
    ['trends-all-title', 'UP', 15000, 1],
  ],
  [flow('STORY-026-trend-chart')]: [
    ['disclaimer-footer', 'DOWN', 30000, 1],
    ['trends-title', 'UP', 30000, 1],
  ],
  [flow('STORY-027-multi-marker')]: [['trends-row-CHOL_TOTAL', 'DOWN', 15000, 1]],
};

// all files are read and counted before any is written
const out = [];
for (const [file, list] of Object.entries(edits)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [id, direction, limit, times] of list) {
    const old = `id: ${id}\n    direction: ${direction}\n    timeout: ${limit}\n`;
    const parts = text.split(old);
    if (parts.length - 1 !== times) { process.stderr.write(`${file}: expected the search for ${id} (${direction}) ${times} time(s), found ${parts.length - 1}. Nothing was changed.\n`); process.exit(1); }
    text = parts.join(old.replace(`timeout: ${limit}`, 'timeout: 60000'));
  }
  out.push([file, text]);
}
if (check) { process.stdout.write('ok: every search is found as often as expected\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
