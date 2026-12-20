#!/usr/bin/env node
// Slice 4 amendment to PROTECTED STORY-101 screen tests (compliance M3, team lead decision 20 Dec 2026), prepared by the qa-lead for the fast path.
// The server refuses undo from exactly t + 7 days (`undo_expired`), so a date alone is wrong on the last morning. The undo deadline is now shown with the time, India time:
//   "27 Dec 2026, 3:30 pm"  (date as before; comma and one space; 12-hour clock, no leading zero, minutes always two digits; lowercase "am" or "pm", one space before it;
//   Asia/Kolkata, no zone suffix; 12:00 am is midnight, 12:00 pm is noon). The fixture 2026-12-27T10:00:00Z is 15:30 in India. The deletion and backup dates stay date-only.
// Only expected strings change (each now also says the time); no assertion is removed or weakened. New, unprotected tests that pin the time zone and the 12-hour edge cases
// are in apps/{web,mobile}/test/STORY-101.undo-time.test.tsx (to be added to the protected list).
//
//   node docs/testing/s4-protected-amendments/amend-undo-time.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-undo-time.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
// Apply it in the same PR as the screen change (react developer).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const OLD = '27 Dec 2026';
const NEW = '27 Dec 2026, 3:30 pm';

// each `old` must occur exactly once in its file; `new` is old with the date replaced
const sub = (s) => s.replace(OLD, NEW);
const files = {
  'apps/web/test/STORY-101.withdraw-consent.test.tsx': [
    `AC10 within the 7 days the banner says "Consent withdrawn. You can undo this until ${OLD}." and the owner`,
    `.toBe('Consent withdrawn. You can undo this until ${OLD}.');`,
    `      'You can undo this until ${OLD}.',`,
    `AC9 done says "Nani\\'s page is hidden. You can undo this until ${OLD}." with one OK button`,
    `.toContain('Nani\\'s page is hidden. You can undo this until ${OLD}.');`,
  ],
  'apps/mobile/test/STORY-101.withdraw-consent.test.tsx': [
    `AC10 within the 7 days the banner says "Consent withdrawn. You can undo this until ${OLD}." with`,
    `.toBe('Consent withdrawn. You can undo this until ${OLD}.');`,
    `      'You can undo this until ${OLD}.',`,
    `.toContain('Nani\\'s page is hidden. You can undo this until ${OLD}.');`,
  ],
  // e2e web: the dialog and banner assertions end at "until"; make them say the time too (India time, the same format), computed from the server's withdrawn_at.
  'e2e/web/STORY-101-withdraw-consent.spec.ts': [
    [`    await expect(page.getByRole('dialog')).toContainText(dmy(new Date(t + 7 * 86_400_000).toISOString()));`,
     `    await expect(page.getByRole('dialog')).toContainText(dmyt(new Date(t + 7 * 86_400_000).toISOString()));`],
    [`const dmy = (iso: string) =>`,
     `const hm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });\nconst dmyt = (iso: string) => \`\${dmy(iso)}, \${hm(iso)}\`;\nconst dmy = (iso: string) =>`],
    [`toContainText('Consent withdrawn. You can undo this until');`,
     `toContainText(/Consent withdrawn\\. You can undo this until \\d{1,2} \\w{3} 20\\d{2}, \\d{1,2}:\\d{2} (am|pm)\\./);`],
    [`await expect(dlg.getByText(/You can undo this until/)).toBeVisible();`,
     `await expect(dlg.getByText(/You can undo this until \\d{1,2} \\w{3} 20\\d{2}, \\d{1,2}:\\d{2} (am|pm)\\./)).toBeVisible();`],
  ],
  'e2e/mobile/STORY-101-withdraw-consent.yaml': [
    [`- assertVisible: ".*You can undo this until.*"`, `- assertVisible: ".*You can undo this until [0-9]{1,2} [A-Za-z]{3} 20[0-9]{2}, [0-9]{1,2}:[0-9]{2} (am|pm)\\\\..*"`],
    [`- assertVisible: ".*page is hidden. You can undo this until.*"`, `- assertVisible: ".*page is hidden. You can undo this until [0-9]{1,2} [A-Za-z]{3} 20[0-9]{2}, [0-9]{1,2}:[0-9]{2} (am|pm)\\\\..*"`],
  ],
};

let bad = 0;
const out = [];
for (const [file, list] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const item of list) {
    const [o, n] = Array.isArray(item) ? item : [item, sub(item)];
    const count = text.split(o).length - 1;
    if (count !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${count}: ${o.slice(0, 80)}\n`); bad++; continue; }
    text = text.replace(o, () => n);
  }
  out.push([file, text]);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${out.length} files)\n`); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
