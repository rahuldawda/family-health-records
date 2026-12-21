#!/usr/bin/env node
// Amendment to PROTECTED S4-10 screen tests (qa-lead, 21 Dec 2026): compliance revised the delete-account wording to match CONSENT.md C9, and the words belong to the catalogue (packages/i18n/locales/en/delete.json), not to a test.
// The web and mobile STORY-088 screen tests now read every sentence of the explain screen, the confirmation and the sign-in screen from the keys del.title, body, b1 to b7, untilDate, fullyBy, pendingBy, pendingKeepUntil and
// pendingFully (b7 is the new bullet), with the dates filled in. What stays pinned in plain numbers is the timeline of C9: the text of b3 says 23 days and 30 days, b4 says 7 days (so a re-worded key cannot drift from the
// 7, 23 and 30 split), the dates themselves, the old "is being deleted on" sentence being gone, and the absence of "papers". The apply order is: the earlier amend-s4-10-decisions.mjs first (it is on #62 already).
// STORY-088 AC12 in the story file is re-worded to the same split. The e2e specs search for the anchors "deleted by", "keep it until" and "fully deleted by", which the new sentences keep: no change there.
//
//   node docs/testing/s4/amend-s4-10-c9-keys.mjs --check
//   node docs/testing/s4/amend-s4-10-c9-keys.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const HELPERS_OLD = 'const noop = () => {};\n';
const HELPERS_NEW = `const noop = () => {};
// the sentences come from the catalogue (packages/i18n/locales/en/delete.json); React escapes the text it draws, so the expected text is escaped the same way
const cat = (key: string, o?: Record<string, unknown>) => createI18n({ locale: 'en-IN' }).t(key, o);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const expectText = (html: string, s: string) => { expect(s, 'the key has a text').not.toMatch(/^del\\./); expect(html).toContain(esc(s)); };
`;
const EXPLAIN_OLD = `    expect(html).toContain('Delete your account');
    expect(html).toMatch(/remove your name, your records and your files from this app/);
    expect(html).toMatch(/Reports you added for other people stay with them/);
    expect(html).toMatch(/Your own reports are removed/);
    expect(html).not.toMatch(/papers/i);
    expect(html).toMatch(/Your family will see that you have left/);
    expect(html).toContain('Your data is removed within 23 days');
    expect(html).toContain('every backup copy is gone within 30 days');
    expect(html).toContain('You can change your mind for 7 days');
    expect(html).toMatch(/Consent you recorded for someone else stays with that person, without your name/);
`;
const EXPLAIN_NEW = `    for (const k of ['title', 'body', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']) expectText(html, cat(\`del.\${k}\`));
    expect(html).not.toMatch(/papers/i);
    // the timeline of CONSENT.md C9 stays pinned in numbers: 23 days for live data, 30 days with the backups, 7 days to change one's mind
    expect(cat('del.b3')).toMatch(/\\b23 days\\b/); expect(cat('del.b3')).toMatch(/\\b30 days\\b/); expect(cat('del.b4')).toMatch(/\\b7 days\\b/);
`;
const edits = [
  [HELPERS_OLD, HELPERS_NEW, 1],
  [EXPLAIN_OLD, EXPLAIN_NEW, 1],
  ["expect(html).toContain('You can change your mind until 27 Dec 2026');", "expectText(html, cat('del.untilDate', { date: '27 Dec 2026' }));", 1],
  ["expect(html).toContain('Your account will be fully deleted by 19 Jan 2027');", "expectText(html, cat('del.fullyBy', { date: '19 Jan 2027' }));", 1],
  ["expect(html).toContain('Your account will be deleted by 12 Jan 2027');", "expectText(html, cat('del.pendingBy', { date: '12 Jan 2027' }));", 2],
  ["expect(html).toContain('You can keep it until 27 Dec 2026');", "expectText(html, cat('del.pendingKeepUntil', { date: '27 Dec 2026' }));", 1],
  ["expect(html).toContain('deleted by 1 Mar 2027');", "expectText(html, cat('del.pendingBy', { date: '1 Mar 2027' }));", 1],
  ["expect(html).toContain('keep it until 7 Feb 2027');", "expectText(html, cat('del.pendingKeepUntil', { date: '7 Feb 2027' }));", 1],
  ["expect(html).toContain('fully deleted by 19 Jan 2027');", "expectText(html, cat('del.pendingFully', { date: '19 Jan 2027' }));", 1],
];
const AC12_OLD = '12. **Given** a request less than 7 days old, **when** the user signs in again in the app or on the web, **then** the account sees only one screen, "Your account is being deleted on <date>. Keep my account?" (the date is supplied by the server), and no group data. Choosing "Keep my account" cancels the request; the person then goes through the consent screens again (CN-1 to CN-4, `docs/design/mobile/consent.md`), which write new records (`consent_records` stays append-only), before seeing the family (team lead, 20 Dec 2026). From day 8 there is no cancel: sign-in shows no "Keep my account" choice and the deletion goes ahead (S4-Q5, team lead and compliance, 20 Dec 2026).';
const AC12_NEW = '12. **Given** a request at time t less than 7 days old, **when** the user signs in again in the app or on the web, **then** the account sees only one screen, with no group data, that says "Your account will be deleted by <t + 23 days>." and "You can keep it until <t + 7 days>." (dates supplied by the server) and offers "Keep my account". Choosing it cancels the request; the person then goes through the consent screens again (CN-1 to CN-4, `docs/design/mobile/consent.md`), which write new records through `record_my_consent_again` (`consent_records` stays append-only), before seeing the family (team lead, 20 Dec 2026). From day 8 (t + 7 days) there is no cancel: the screen says "Your account will be deleted by <t + 23 days>." and that, backup copies included, it is fully deleted by <t + 30 days>, shows no "Keep my account" choice, and the deletion goes ahead (S4-Q5 and CONSENT.md C9, team lead and compliance, 20 Dec 2026). The words are the catalogue\'s (`delete.json`: `pendingBy`, `pendingKeepUntil`, `pendingFully`).';

const jobs = [
  { file: 'apps/web/test/STORY-088.delete-account-screen.test.tsx', edits },
  { file: 'apps/mobile/test/STORY-088.delete-account-screen.test.tsx', edits },
  { file: 'docs/stories/STORY-088.md', edits: [[AC12_OLD, AC12_NEW, 1]] },
];
const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, , n] of j.edits) { const found = text.split(old).length - 1; if (found !== n) problems.push(`${j.file}: expected ${n} of the old text, found ${found}: ${old.slice(0, 60).replace(/\n/g, ' ')}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as often as expected\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
