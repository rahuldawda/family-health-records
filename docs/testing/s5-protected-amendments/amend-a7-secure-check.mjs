#!/usr/bin/env node
// Amendment to ONE PROTECTED device-check script (androidqa, 22 Dec 2026), S5-A7 (security M-A7-2, R7.1), for qa-lead approval: the `secure` step of e2e/mobile/STORY-001-upload-device-checks.sh greps the
// text "FLAG_SECURE" in `dumpsys window windows`. On API 36 that dump prints the window flags as names without the FLAG_ prefix (fl=... SECURE ...) or as hex (fl=...), so the word is not found even when the
// flag is set: the check failed on every upload screen in PR #94 job 157821979222 and #121 job 157824004173, while the app does set it (the recents/screencap of these screens are blank, run-maestro.sh shoot_secure).
// The step now judges only the app's own window block (security review: `grep -A40` could read the next window, e.g. the launcher) and accepts the name with or without the prefix, or bit 0x2000 (FLAG_SECURE) of a hex fl= value (plain, #, 0x; a name such as DRAWS_... is not read as hex). It still FAILS when none of the three is present, so the guard is not weakened (the hex test was checked locally with sample dumps: 81812100 passes, 81810100 fails). Nothing else in the script changes.
//
//   node docs/testing/s5-protected-amendments/amend-a7-secure-check.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-secure-check.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-001-upload-device-checks.sh';
const old = '    adb shell dumpsys window windows | grep -A40 "$PKG" | grep -q "FLAG_SECURE" || fail "the window of $PKG has no FLAG_SECURE on this screen"\n';
const neu = `    # API 36 prints the flags as names without the prefix (SECURE) or as hex (fl=81812100, fl=#81812100, fl=0x81812100). Judge ONLY our window's block of the dump (a block starts at a "Window #" line and
    # holds our package's name): the next window, for example the launcher, must not count. Accept FLAG_SECURE, SECURE as a word, or bit 0x2000 of the first hex fl= value.
    win=$(adb shell dumpsys window windows | awk -v p="$PKG" '/^ *Window #/{w=index($0,p)>0} w')
    [ -n "$win" ] || fail "no window of $PKG in the dump"
    fl=$(printf '%s\\n' "$win" | grep -o -E ' fl=(#|0x)?[0-9a-fA-F]+( |$)' | head -n 1 | sed -E 's/^ fl=(#|0x)?//; s/ $//')
    if printf '%s\\n' "$win" | grep -q -E 'FLAG_SECURE|[ =]SECURE([ }]|$)'; then :
    elif [ -n "$fl" ] && [ $(( 0x$fl & 0x2000 )) -ne 0 ]; then :
    else fail "the window of $PKG has no FLAG_SECURE on this screen"; fi
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
