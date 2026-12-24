#!/usr/bin/env node
// Amendment (qa-lead, 23 Dec 2026) for signed results (docs/design/contracts/SIGNED-VALUES.md 247b2f73, clinical ruling): a fifth range state, 'unclear' ("Can't tell if High or Low"), after the four.
// STORY-074's approved tests pin four states and four words. Only the counts, the word list, the order list and the titles that say "four" change; every check still runs, for five states.
// Node only: node docs/testing/s5-protected-amendments/amend-signed-values-states.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const UI = 'packages/ui/test/STORY-074.range-status.test.ts';
const WEB = 'apps/web/test/STORY-074.range-status.test.tsx';
const ANDROID = 'apps/mobile/test/STORY-074.range-status.test.tsx';
const WORDS = ["const WORDS = ['High', 'Low', 'In range', 'No range on report'];", "const WORDS = ['High', 'Low', 'In range', 'No range on report', \"Can't tell if High or Low\"];"];
// [file, old, new, how often]
const edits = [
  [UI, "//   export type RangeState = 'high' | 'low' | 'in_range' | 'no_range'\n", "//   export type RangeState = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear'      ('unclear' only for a signed result, SIGNED-VALUES.md)\n", 1],
  [UI, 'in the order high, low, in_range, no_range\n', 'in the order high, low, in_range, no_range, unclear\n', 1],
  [UI, ...WORDS, 1],
  [UI, 'STORY-074 AC1 four states, each with', 'STORY-074 AC1 five states, each with', 1],
  [UI, "it('STORY-074 AC1 the states are high, low, in range and no range, in that order', () => expect([...RANGE_STATES]).toEqual(['high', 'low', 'in_range', 'no_range']));",
    "it('STORY-074 AC1 the states are high, low, in range, no range and unclear, in that order', () => expect([...RANGE_STATES]).toEqual(['high', 'low', 'in_range', 'no_range', 'unclear']));", 1],
  [UI, 'the words are exactly High, Low, In range and No range on report, from', "the words are exactly High, Low, In range, No range on report and Can\\'t tell if High or Low, from", 1],
  [UI, "the four icons are four different names and the four word keys are four different keys', () => {", "the five icons are five different names and the five word keys are five different keys', () => {", 1],
  [UI, '.icon)).size).toBe(4);', '.icon)).size).toBe(5);', 1],
  [UI, '.wordKey)).size).toBe(4);', '.wordKey)).size).toBe(5);', 1],
  [UI, 'the four states are still told apart', 'the five states are still told apart', 1],
  [UI, 'against the surface, for all four states', 'against the surface, for all five states', 1],
  [UI, 'at least 3:1 and 4.5:1 for all four states', 'at least 3:1 and 4.5:1 for all five states', 1],
  [UI, 'at least 8.5:1 for the four states and for Unverified', 'at least 8.5:1 for the five states and for Unverified', 1],
  [UI, 'expect(roles).toHaveLength(6);', 'expect(roles).toHaveLength(7);', 1],
  [UI, 'are the four catalogue strings, and none is advice', 'are the five catalogue strings, and none is advice', 1],
  [WEB, ...WORDS, 1],
  [WEB, 'the four states are drawn with', 'the five states are drawn with', 1],
  [WEB, "the four states draw four different icon ids'", "the five states draw five different icon ids'", 1],
  [WEB, 'expect(new Set(ids).size).toBe(4);', 'expect(new Set(ids).size).toBe(5);', 1],
  [WEB, 'exactly one of the four catalogue strings', 'exactly one of the five catalogue strings', 1],
  [ANDROID, ...WORDS, 1],
  [ANDROID, 'the four states are drawn with', 'the five states are drawn with', 1],
  [ANDROID, 'the icons of the other three states are not', 'the icons of the other four states are not', 1],
  [ANDROID, "the four states draw four different icon ids'", "the five states draw five different icon ids'", 1],
  [ANDROID, 'expect(new Set(ids).size).toBe(4);', 'expect(new Set(ids).size).toBe(5);', 1],
  [ANDROID, 'exactly one of the four catalogue strings', 'exactly one of the five catalogue strings', 1],
];

const files = new Map();
for (const [file, old, next, times] of edits) {
  const text = files.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const found = text.split(old).length - 1;
  if (found !== times) { process.stderr.write(`${file}: expected ${times} of ${JSON.stringify(old.slice(0, 80))}, found ${found}. Nothing was changed.` + '\n'); process.exit(1); }
  files.set(file, text.split(old).join(next));
}
if (!check) for (const [file, text] of files) writeFileSync(resolve(root, file), text);
process.stdout.write(`${check ? 'would change' : 'changed'} ${files.size} files` + '\n');
