#!/usr/bin/env node
// Amendment to PROTECTED Maestro flows (S5-A11), after the first emulator run of PR #125 (run 51277264921, job 158401073209). No expected value changes.
//
// 1. STORY-014-ai-and-rest NEEDS THE QA-LEAD: its way in changes. Its seed (seed-review-ai) has two waiting values and none checked, and the Home card is drawn only when some value was checked
//    (ReviewCard.tsx; NAVIGATION 11.4 state 3, contract S5-A11.md "Card"), so `review-card-check` can never appear. The flow now opens VR-1 from Trends ("Check them", trends-waiting-check), which
//    shows in state 3 with and without the health summary of PR #114. Everything it asserts after that is unchanged.
// 2. The other three flows: A WAIT AND SCROLL ONLY. Each look for the Home card goes through subflows/find-on-home.yaml (down and up, until it is there), and each assertion on a part of the card
//    is preceded by the look for that part, so a small screen or 200% text cannot leave it outside the view.
//
//   node docs/testing/s5-protected-amendments/amend-a11-android-home-card.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-android-home-card.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const find = (id) => `- runFlow:
    file: subflows/find-on-home.yaml
    env:
      ID: ${id}
`;
const scroll = (id) => `- scrollUntilVisible:
    element:
      id: ${id}
    timeout: 20000
`;
const tapCheck = `- tapOn:
    id: review-card-check
`;
const countIs = (name) => `- assertVisible:
    id: review-card-count
    text: "\${${name}} values to check"
`;
const titleIs = `- assertVisible:
    id: review-card-title
    text: "Values to check"
`;

// file -> [old text, new text, how many times it is there]
const edits = {
  'e2e/mobile/STORY-014-ai-and-rest.yaml': [
    [`${scroll('review-card-check')}${tapCheck}`, `# none of the two values is checked yet, so Home has no "Values to check" card: the way in is Trends
- runFlow:
    file: subflows/open-trends.yaml
- extendedWaitUntil:
    visible:
      id: trends-waiting
    timeout: 30000
- scrollUntilVisible:
    element:
      id: trends-waiting-check
    timeout: 20000
- tapOn:
    id: trends-waiting-check
`, 1],
  ],
  'e2e/mobile/STORY-014-value-review.yaml': [
    [`${scroll('review-card-check')}${titleIs}${countIs('PENDING_COUNT')}${tapCheck}`,
      `${find('review-card-title')}${titleIs}${find('review-card-count')}${countIs('PENDING_COUNT')}${find('review-card-check')}${tapCheck}`, 1],
    [`${scroll('review-card-count')}${countIs('PENDING_LEFT_AFTER_ONE')}`, `${find('review-card-count')}${countIs('PENDING_LEFT_AFTER_ONE')}`, 2],
    // after the two restarts the card is tapped next
    [`${countIs('PENDING_LEFT_AFTER_ONE')}# SEC`, `${countIs('PENDING_LEFT_AFTER_ONE')}${find('review-card-check')}# SEC`, 1],
    [`${countIs('PENDING_LEFT_AFTER_ONE')}${tapCheck}`, `${countIs('PENDING_LEFT_AFTER_ONE')}${find('review-card-check')}${tapCheck}`, 1],
  ],
  'e2e/mobile/STORY-014-value-review-calm.yaml': [
    [`${scroll('review-card-check')}${countIs('PENDING_COUNT')}${tapCheck}`, `${find('review-card-count')}${countIs('PENDING_COUNT')}${find('review-card-check')}${tapCheck}`, 1],
  ],
  'e2e/mobile/STORY-013-routing.yaml': [
    [`${scroll('review-card-count')}${titleIs}${countIs('WAITING_COUNT')}- assertVisible:
    id: review-card-check
`, `${find('review-card-title')}${titleIs}${find('review-card-count')}${countIs('WAITING_COUNT')}${find('review-card-check')}- assertVisible:
    id: review-card-check
`, 1],
    [`- back
- back
${scroll('review-card-check')}`, `- back
- back
${find('review-card-check')}`, 1],
  ],
};

const texts = new Map();
for (const [file, list] of Object.entries(edits)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu, times] of list) {
    const n = text.split(old).length - 1;
    if (n !== times) { process.stderr.write(`${file}: expected the old text ${times} time(s), found ${n}: ${JSON.stringify(old.slice(0, 80))}. Nothing was changed.\n`); process.exit(1); }
    text = text.split(old).join(neu);
  }
  texts.set(file, text);
}
if (check) { process.stdout.write('ok: every old text is found as often as expected\n'); process.exit(0); }
for (const [file, text] of texts) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
