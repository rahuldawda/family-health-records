#!/usr/bin/env node
// Amendment to TWO PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-B8, for qa-lead approval: PR #114, job 158196904176 (b84c8eb). Scroll and order only; every assertion keeps its words.
// What the dumps show (320x640, Standard and font scale 2.0): both failures are content that is rendered and in the dump but partly off the bottom edge or behind the bottom bar, so Maestro (which needs the element
// 100% in view) does not count it as visible. The cards are all there, in the seed's order: nothing is missing from the summary.
//  1. STORY-028-health-summary, offline step: the "offline-banner" is added at the top (the step now passes), which pushes the page down; the dump has summary-card-TG's name, value, unit and word, but not its range
//     and date lines: the card is cut by the bottom of the screen. The flow scrolls to the card again before asserting it.
//  2. STORY-028-health-summary at font scale 2.0: the first Out of range card is drawn (name, value, unit, status icon and "High" are all in the dump) at the very bottom, behind the tab bar. The flow now reads the
//     card top to bottom: the value and the unit first, then scrolls to the status word and asserts it (the same three assertions, the word last, because scrolling to the word lifts the value off the top).
//  3. After the person is switched back (SC-13), and in the Calm flow's first Out of range card, the same bottom-edge risk: the same scroll first.
// `both` = scroll DOWN (optional, 6 s), then UP (15 s): the element is found whichever side of the screen it is on, and the step is a no-op when it is already fully in view.
//
//   node docs/testing/s5-protected-amendments/amend-b8-android-scroll-cards.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-android-scroll-cards.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const scr = (id, dir, tail) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: ${dir}\n    timeout: ${tail}`;
// first try optional (quiet when the element is on the other side), second must find it
const both = (id) => `${scr(id, 'DOWN', '6000\n    optional: true')}\n${scr(id, 'UP', '15000')}\n`;
// optional on both tries: for a screen that may still be loading (the following wait is the real check)
const bothOpt = (id) => `${scr(id, 'DOWN', '6000\n    optional: true')}\n${scr(id, 'UP', '6000\n    optional: true')}\n`;
const S = 'e2e/mobile/STORY-028-health-summary.yaml', C = 'e2e/mobile/STORY-028-health-summary-calm.yaml';
const edits = [
  [S,
    '- assertVisible:\n    id: summary-status-${OUT_CODE}-word\n    text: "High|Low"\n# AC-5: the first out-of-range value is visible in full and equals the seeded number (assertVisible with text matches the whole text, so a cut value fails)\n- assertVisible:\n    id: summary-value-${OUT_CODE}\n    text: ${OUT_VALUE}\n- assertVisible:\n    id: summary-unit-${OUT_CODE}\n',
    '# AC-5: the first out-of-range value is visible in full and equals the seeded number (assertVisible with text matches the whole text, so a cut value fails)\n' + both('summary-value-${OUT_CODE}') + '- assertVisible:\n    id: summary-value-${OUT_CODE}\n    text: ${OUT_VALUE}\n- assertVisible:\n    id: summary-unit-${OUT_CODE}\n# AC-4 (word High or Low): read last, because the word is the lowest line of the card and may need a scroll\n' + both('summary-status-${OUT_CODE}-word') + '- assertVisible:\n    id: summary-status-${OUT_CODE}-word\n    text: "High|Low"\n', 1],
  [S,
    '- assertVisible:\n    id: summary-card-${MANY_LATEST_HIDDEN_CODE}\n- assertNotVisible: ".*saved copy.*"\n',
    both('summary-card-${MANY_LATEST_HIDDEN_CODE}') + '- assertVisible:\n    id: summary-card-${MANY_LATEST_HIDDEN_CODE}\n- assertNotVisible: ".*saved copy.*"\n', 1],
  [S,
    '- extendedWaitUntil:\n    visible:\n      id: summary-value-${OUT_CODE}\n    timeout: 30000\n- assertNotVisible:\n    id: summary-card-${MANY_OUT_HIDDEN_CODE}\n',
    bothOpt('summary-value-${OUT_CODE}') + '- extendedWaitUntil:\n    visible:\n      id: summary-value-${OUT_CODE}\n    timeout: 30000\n- assertNotVisible:\n    id: summary-card-${MANY_OUT_HIDDEN_CODE}\n', 1],
  [C,
    '- assertVisible:\n    id: summary-value-${OUT_CODE}\n    text: ${OUT_VALUE}\n- assertVisible:\n    id: summary-status-${OUT_CODE}-word\n    text: "High|Low"\n',
    both('summary-value-${OUT_CODE}') + '- assertVisible:\n    id: summary-value-${OUT_CODE}\n    text: ${OUT_VALUE}\n' + both('summary-status-${OUT_CODE}-word') + '- assertVisible:\n    id: summary-status-${OUT_CODE}-word\n    text: "High|Low"\n', 1],
];

const files = new Map();
for (const [f] of edits) if (!files.has(f)) files.set(f, readFileSync(resolve(root, f), 'utf8'));
const problems = edits.map(([f, old, , n]) => [f, old, n, files.get(f).split(old).length - 1]).filter(([, , n, got]) => got !== n).map(([f, old, n, got]) => `${f}: expected the old text ${n} time(s), found ${got}: ${old.split('\n').slice(0, 2).join(' ')}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as expected\n'); process.exit(0); }
for (const [f, old, neu] of edits) files.set(f, files.get(f).split(old).join(neu));
for (const [f, text] of files) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
