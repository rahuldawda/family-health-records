#!/usr/bin/env node
// Edit to the PROTECTED test apps/mobile/test/STORY-078.secure-screens.test.ts, prepared by the qa-lead on 20 Dec 2026 at the team lead's request.
// The slice 3 wiring (apps/mobile/src/AppRoot.tsx, `Where`) adds five screens that show family data or personal details: 'gate' (the waiting screen while the age gate is
// closed), 'aboutYou' (FS-1: the person's name and, after a handover, date of birth), 'more', 'family' (FS-2 and its sub-screens) and 'activity'. AppRoot
// reuses home's window through a local mapping (`secureKey`), so the pinned set stays four and the test only tolerates the new screens. This edit pins them:
// SECURE_SCREENS must hold exactly these nine keys, so the set no longer depends on a private mapping, and the flag is set once and cleared once across them.
// What the source must then do (react-developer): add the five names to `ScreenName` and to `SECURE_SCREENS` in apps/mobile/src/secure-screens.ts, and drop the
// `secureKey` mapping in AppRoot.tsx. Each old text must occur exactly once or nothing is changed.
//   node docs/testing/s3-protected-amendments/amend-secure-screens.mjs --check
//   node docs/testing/s3-protected-amendments/amend-secure-screens.mjs        (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../../../apps/mobile/test/STORY-078.secure-screens.test.ts');
const check = process.argv.includes('--check');
const edits = [
  {
    old: "  it('STORY-078 AC5 records and the lock screen are secure; sign-in, invite, consent and the policy are not', () => {\n    expect([...SECURE_SCREENS].sort()).toEqual(['home', 'lock', 'settings', 'settingsPrivacy']);\n  });\n",
    new: "  it('STORY-078 AC5 records, the family screens and the lock screen are secure; sign-in, invite, consent and the policy are not', () => {\n    // slice 3: the age-gate waiting screen, FS-1 About you, More, Family (with its sub-screens) and Activity show family data or personal details\n    expect([...SECURE_SCREENS].sort()).toEqual(['aboutYou', 'activity', 'family', 'gate', 'home', 'lock', 'more', 'settings', 'settingsPrivacy']);\n  });\n\n  it('STORY-078 AC5 / STORY-100 the slice 3 screens are secure by their own names, with no mapping needed: each one keeps the window secure', async () => {\n    for (const s of ['gate', 'aboutYou', 'more', 'family', 'activity'] as ScreenName[]) {\n      const { api, sec } = make();\n      expect(await sec.show('signin')).toBe(true);\n      expect(api.preventScreenCaptureAsync).not.toHaveBeenCalled();\n      expect(await sec.show(s)).toBe(true);\n      expect(api.preventScreenCaptureAsync, s).toHaveBeenCalledTimes(1);\n      expect(await sec.show('signin')).toBe(true);\n      expect(api.allowScreenCaptureAsync, s).toHaveBeenCalledTimes(1);\n    }\n  });\n\n  it('STORY-078 AC5 / STORY-100 the flag is set once while a person goes About you, Home, More, Family, Activity and back, and cleared once on leaving', async () => {\n    const { api, sec } = make();\n    for (const s of ['signin', 'gate', 'aboutYou', 'home', 'more', 'family', 'more', 'activity', 'more', 'home', 'signin'] as ScreenName[]) await sec.show(s);\n    expect(api.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);\n    expect(api.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);\n  });\n\n  it('STORY-078 AC5 / STORY-100 if the window cannot be made secure, FS-1 and the family screens are told so (fail closed): nothing about the person is drawn', async () => {\n    for (const s of ['gate', 'aboutYou', 'more', 'family', 'activity'] as ScreenName[]) expect(await make(true).sec.show(s), s).toBe(false);\n  });\n",
  },
];

let text = readFileSync(file, 'utf8');
let failed = false;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`FAIL: expected the old text once, found ${n}\n`); failed = true; continue; }
  text = text.replace(e.old, () => e.new);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
process.stdout.write(`${check ? 'ok  ' : 'edit'} apps/mobile/test/STORY-078.secure-screens.test.ts (${edits.length} change)\n`);
if (!check) writeFileSync(file, text);
process.stdout.write(check ? 'Found once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
