#!/usr/bin/env node
// Edit to the PROTECTED page docs/testing/SLICE3_UI_CONTRACT.md, prepared by the qa-lead on 20 Dec 2026: the test ids and the URL rule that web-qa and android-qa
// needed and the team lead decided (navigation to Family and Activity, the FS-6 Back button, the transfer confirmation, Android paging). One exact text
// replacement; the old text must occur exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-ui-contract-nav.mjs --check
//   node docs/testing/s3-protected-amendments/amend-ui-contract-nav.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../SLICE3_UI_CONTRACT.md');
const check = process.argv.includes('--check');
const OLD = '## 6. Questions this work raised';
const NEW = `## 5a. Navigation ids, Back, the transfer confirmation, paging and URLs (decided by the team lead, 20 Dec 2026, for the Playwright and Maestro flows)
| Id | Where | What it is |
| --- | --- | --- |
| \`nav-more\` | web, the main navigation | the link or button that opens "More" |
| \`tab-more\` | Android, the tab bar | the "More" tab |
| \`more-family\` | web and Android, inside More | the row "Family" (opens FS-2) |
| \`more-activity\` | web and Android, inside More | the row "Activity" (opens the activity screen) |
| \`agree-back\` | FS-6, web and Android | the Back control of "<Name>'s agreement" (leaving without saving shows \`agree-notsaved\`, section 3) |
| \`transfer-done\` | FS-10, after a successful transfer | the line "<Name> is now the owner." that replaces the form; the former owner can then leave or delete the account |
| \`activity-more\` | the activity screen, web and Android | "Show more" at the end of the list, while \`hasMore\` is true (on Android it is also the way to page; it was already listed under SC-4) |
URLs (web): every owner-only screen (People and roles, Transfer ownership, Leave requests, Invite someone) and FS-3 "Add a person" has its own address, because the stale-link specs open them directly and expect "Only the owner can do this" or "Only the owner or a caregiver can add a person" with Back (\`owner-only\`, \`not-allowed\`). The route names are the react-developer's, in \`apps/web/src/router.ts\`; the specs read them from there. Android has no addresses: the Maestro flows reach those screens through \`tab-more\`, \`more-family\` and the rows of FS-2.
The screen tests do not cover these ids (they belong to the app shell and the flows); the pieces they point to are covered: \`transfer-confirm-*\` and \`transfer-banner\` in section 3, \`owner-only\` and \`not-allowed\` in section 3.

## 6. Questions this work raised`;

const text = readFileSync(file, 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`FAIL: expected the old text once, found ${n}. Nothing was changed.\n`); process.exit(1); }
process.stdout.write(`${check ? 'ok  ' : 'edit'} docs/testing/SLICE3_UI_CONTRACT.md\n`);
if (!check) writeFileSync(file, text.replace(OLD, () => NEW));
process.stdout.write(check ? 'Found once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
