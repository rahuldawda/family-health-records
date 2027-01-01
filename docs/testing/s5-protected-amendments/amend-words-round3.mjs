#!/usr/bin/env node
// Amendment for the last wording corrections of v1 (react-engineer; branch feat/words-round3; OD-051, the 21 texts the owner approved on 1 Jan 2027).
// EXPECTED WORDS ONLY: every assertion keeps its element, its matcher and its meaning; only the words it expects become the approved ones. No test is added,
// removed, skipped or loosened. Titles and comments that quote an old text follow. The qa-lead reviews it because assertions change. Worth a look:
//   - STORY-087 menu tests search the raw HTML, where React writes an apostrophe as &#x27;. The "does not contain" line has to change too, or it can never fail.
//   - STORY-092 pseudo-locale: "Nothing is kept" is no longer a text of the app, so its "does not contain" would be empty: it becomes "This cannot be undone".
//   - STORY-014 e2e: the new line has no name in it, so the template with the person's name becomes a plain text.
//   - STORY-092 Android: "Nothing is kept" goes, and "will be deleted" takes its place in the pattern, so the pattern still checks three parts.
//
//   node docs/testing/s5-protected-amendments/amend-words-round3.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-words-round3.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const CHECK_THESE = 'The owner and caregivers can check these. Members can check their own.';
const ACCOUNT_OLD = 'We did not save anything about you.';
const ACCOUNT = 'We did not make an account for you.';
const DELETE_OLD = 'Delete your account? This cannot be undone.';
const DELETE = 'Delete your account? After 7 days this cannot be undone.';
const DECLINE_OLD = 'will be deleted. Nothing is kept. This cannot be undone.';
const DECLINE = 'will be deleted. This cannot be undone.';
const DECLINED_OLD = 'Declined. Nothing was kept.';
const DECLINED = 'Declined. The profile is deleted.';

const review = [['Only the owner, a caregiver or Asha can check these', CHECK_THESE, 3]];
const exportMenu = [
  ["toContain('Export everything I can see')", "toContain('Export the family&#x27;s records')", 2],
  ['"Export everything I can see" to the owner only', '"Export the family\'s records" to the owner only', 1],
];
const childApproval = [
  ['the confirm says what is deleted and that nothing is kept, and', 'the confirm says what is deleted and that this cannot be undone, and', 1],
  [DECLINE_OLD, DECLINE, 1],
  [DECLINED_OLD, DECLINED, 2],
  ["'Nothing is kept'", "'This cannot be undone'", 1],
];
const undoTime = [["Nani's page is hidden. You can undo this until", "Nani's consent is withdrawn. You can undo this until", 1]];
const hidden = ["Nani\\'s page will be hidden from the family right now.", "Nani\\'s page will be hidden from the family right now, except from the owner and the person who added Nani.", 1];
const HIDDEN_ANDROID_OLD = "Nani Withdraw's page will be hidden from the family right now.";
const HIDDEN_ANDROID = "Nani Withdraw's page will be hidden from the family right now, except from the owner and the person who added Nani Withdraw.";

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['apps/mobile/test/STORY-014.value-review.test.tsx', review],
  ['apps/mobile/test/STORY-085.signin-screen.test.tsx', [[ACCOUNT_OLD, ACCOUNT, 1]]],
  ['apps/mobile/test/STORY-087.owner-export-menu.test.tsx', exportMenu],
  ['apps/mobile/test/STORY-088.delete-account-screen.test.tsx', [[DELETE_OLD, DELETE, 2]]],
  ['apps/mobile/test/STORY-092.child-approval.test.tsx', childApproval],
  ['apps/mobile/test/STORY-101.undo-time.test.tsx', undoTime],
  ['apps/mobile/test/STORY-101.withdraw-consent.test.tsx', [
    hidden,
    ['done says the page is hidden and until when', 'done says the consent is withdrawn and until when', 1],
    ["Nani\\'s page is hidden. You can undo", "Nani\\'s consent is withdrawn. You can undo", 1],
  ]],
  ['apps/web/test/STORY-006.upload-screens.test.tsx', [['It will be saved as it was. We could not make this file smaller.', 'It will be saved, but we could not make this file smaller.', 1]]],
  ['apps/web/test/STORY-014.value-review.test.tsx', review],
  ['apps/web/test/STORY-085.signin-screen.test.tsx', [[ACCOUNT_OLD, ACCOUNT, 1]]],
  ['apps/web/test/STORY-087.owner-export-menu.test.tsx', [...exportMenu, ['and "Export everything I can see"\'', 'and "Export the family\\\'s records"\'', 1]]],
  ['apps/web/test/STORY-088.delete-account-screen.test.tsx', [[DELETE_OLD, DELETE, 2]]],
  ['apps/web/test/STORY-092.child-approval.test.tsx', childApproval],
  ['apps/web/test/STORY-101.undo-time.test.tsx', undoTime],
  ['apps/web/test/STORY-101.withdraw-consent.test.tsx', [hidden, ["Nani\\'s page is hidden. You can undo", "Nani\\'s consent is withdrawn. You can undo", 2]]],
  ['docs/testing/SLICE3_UI_CONTRACT.md', [[DECLINE_OLD, DECLINE, 1], [DECLINED_OLD, DECLINED, 1]]],
  ['docs/testing/s5/S5-A11.md', [["'Only the owner, a caregiver or <name> can check these' (<name> by NAVIGATION 11.4)", `'${CHECK_THESE}'`, 1]]],
  ['e2e/mobile/STORY-088-delete-account.yaml', [['Delete your account\\\\? This cannot be undone', 'Delete your account\\\\? After 7 days this cannot be undone', 1]]],
  ['e2e/mobile/STORY-092-parental-consent.yaml', [
    ['.*Decline and delete.*Nothing is kept.*This cannot be undone.*', '.*Decline and delete.*will be deleted.*This cannot be undone.*', 1],
    [DECLINED_OLD, DECLINED, 1],
  ]],
  ['e2e/mobile/STORY-101-withdraw-consent.yaml', [[HIDDEN_ANDROID_OLD, HIDDEN_ANDROID, 2], ['.*page is hidden. You can undo', '.*consent is withdrawn. You can undo', 1]]],
  ['e2e/web/STORY-014-value-review.spec.ts', [
    ['the line "Only the owner, a caregiver or <name> can check these"', `the line "${CHECK_THESE}"`, 1],
    ['`Only the owner, a caregiver or ${w.ownerName} can check these`', `'${CHECK_THESE}'`, 1],
  ]],
  ['e2e/web/STORY-085-google-signin.spec.ts', [[ACCOUNT_OLD, ACCOUNT, 1]]],
  ['e2e/web/STORY-087-owner-export.spec.ts', [
    ['"Export everything I can see" (SC-6)', '"Export the family\'s records" (SC-6)', 1],
    ["'Export everything I can see'", "'Export the family\\'s records'", 2],
    ['- corrections.json: every correction of a result in the family', '- corrections.json: the corrections of results of the people in this copy', 1],
  ]],
  ['e2e/web/STORY-088-delete-account.spec.ts', [[DELETE_OLD, DELETE, 2]]],
  ['e2e/web/STORY-092-parental-consent.spec.ts', [[DECLINE_OLD, DECLINE, 1], [DECLINED_OLD, DECLINED, 2]]],
  ['e2e/web/STORY-101-withdraw-consent.spec.ts', [["Nani Withdraw\\'s page is hidden. You can undo", "Nani Withdraw\\'s consent is withdrawn. You can undo", 1],
    // stricter, asked for by the qa-lead: the whole new sentence
    ['/hidden from the family right now/', '/hidden from the family right now, except from the owner and the person who added Nani Withdraw\\./', 1]]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  if (subs.every(([a]) => !text.includes(a))) { out.push([path, null, file]); continue; }
  for (const [a, b, n] of subs) {
    const found = text.split(a).length - 1;
    if (found !== n) { process.stderr.write(`${file}: expected "${a}" ${n} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
