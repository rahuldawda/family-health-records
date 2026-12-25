#!/usr/bin/env node
// Scroll-time fix to ONE PROTECTED Android flow (STORY-117), team lead fast path (25 Dec 2026). No assertion changes.
// Cause (PR 182, android (check-notices), job 160062233676): in Calm at font scale 2.0 on 320x640, Home is long. Each swipe takes about 2.3 s, so 30 s are 13 swipes; the time ran out while the
// 13th brought "Check them" (review-card-check) on screen: the snapshot taken right after shows it whole, at [32,453][288,509]. STORY-028 already gives the same scroll 120 s.
// So: 120 s for that scroll, 60 s for the other scrolls of the flow that had 30 s. A scroll ends as soon as its element is seen, so a passing run takes no longer.
//
//   node docs/testing/s5-protected-amendments/amend-117-android-scroll-time.mjs --check
//   node docs/testing/s5-protected-amendments/amend-117-android-scroll-time.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-117-auto-accept.yaml';
const text = readFileSync(resolve(root, file), 'utf8');
const lines = text.split('\n');
let home = 0, others = 0, id = null, inScroll = false;
const next = lines.map((line) => {
  // a new command ends the one before, at any depth
  if (/^\s*- /.test(line)) { inScroll = /^\s*- scrollUntilVisible:$/.test(line); id = null; return line; }
  if (!inScroll) return line;
  id = /^\s+id: (\S+)$/.exec(line)?.[1] ?? id;
  if (id === null || !/^\s+timeout: 30000$/.test(line)) return line;
  if (id === 'review-card-check') { home++; return line.replace('30000', '120000'); }
  others++;
  return line.replace('30000', '60000');
}).join('\n');
if (home !== 1 || others !== 16) { process.stderr.write(`${file}: expected 1 scroll to review-card-check and 16 others with 30000, found ${home} and ${others}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: 1 scroll to review-card-check and ${others} others with 30000\n`); process.exit(0); }
writeFileSync(resolve(root, file), next);
process.stdout.write(`amended ${file}\n`);
