#!/usr/bin/env node
// Amendments (qa-lead, 21 Dec 2026), #92, security decision: no export of the database key, not even in the E2E build. Two protected files change:
//  1. e2e/mobile/STORY-051-device-checks.sh, step `keyed`: it needs no DB_KEY_HEX any more. On the pulled file it checks (a) the first 16 bytes are not "SQLite format 3\0" and (b) plain sqlite3 on the file fails with
//     "file is not a database". The wrong-key and right-key proof moves into the app (E2E build only): the deep link fhr-e2e://db-selfcheck, drawn as db-selfcheck-pass or db-selfcheck-fail, run by the new flow
//     e2e/mobile/STORY-051-db-selfcheck.yaml (see docs/testing/s5/S5-B3.md).
//  2. scripts/ci/check-no-standin-in-artefacts.ts: the marker `db-selfcheck` (the link, the pass and fail ids and the module name) joins MARKERS, so no release build may contain it. Idempotent.
// The intent-filter host for the link is a separate, optional script (amend-b3-db-selfcheck-host.mjs) for builds that declare it in with-e2e-network.ts.
//
//   node docs/testing/s5-protected-amendments/amend-b3-db-selfcheck.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-db-selfcheck.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

// ---- 1. the device checks script
const sh = 'e2e/mobile/STORY-051-device-checks.sh';
const shEdits = [
  ['and sqlcipher/sqlite3 on the host for `keyed`.', 'and a plain sqlite3 on the host for `keyed`.'],
  ['# Env: PKG (default dev.fhr.app), DB_KEY_HEX (for `keyed`: the key, read by the test harness from the app in the E2E build only; never printed).\n',
   '# Env: PKG (default dev.fhr.app). The key is never exported, read or passed in: the wrong-key and right-key proof is the app\'s own self-check (e2e/mobile/STORY-051-db-selfcheck.yaml).\n'],
  ['  keyed)      # R1.3: opening without the key fails, with the key returns the card\n'
   + '    adb exec-out run-as "$PKG" cat "$DIR/$DB" > "${TMPDIR:-/tmp}/fhr-store.db" || fail "cannot read the file"\n'
   + '    if sqlcipher "${TMPDIR:-/tmp}/fhr-store.db" "select count(*) from emergency_cards;" >/dev/null 2>&1; then fail "the file opened without a key"; fi\n'
   + '    n=$(sqlcipher "${TMPDIR:-/tmp}/fhr-store.db" "pragma key=\\"x\'$DB_KEY_HEX\'\\"; select count(*) from emergency_cards;" 2>/dev/null | tail -1)\n'
   + '    [ "${n:-0}" -ge 1 ] || fail "with the key no card was found"\n'
   + '    echo "cipher_version: $(sqlcipher "${TMPDIR:-/tmp}/fhr-store.db" "pragma key=\\"x\'$DB_KEY_HEX\'\\"; pragma cipher_version;" 2>/dev/null | tail -1)"; rm -f "${TMPDIR:-/tmp}/fhr-store.db"\n'
   + '    echo "ok: no key, no read; with the key, $n card(s)" ;;\n',
   '  keyed)      # R1.3: the pulled file is not a database to anything without the key (the key itself is never read here)\n'
   + '    tmp="${TMPDIR:-/tmp}/fhr-store.db"\n'
   + '    adb exec-out run-as "$PKG" cat "$DIR/$DB" > "$tmp" || fail "cannot read the file"\n'
   + '    head16=$(dd if="$tmp" bs=16 count=1 2>/dev/null | od -An -tx1 | tr -d \' \\n\')\n'
   + '    echo "first 16 bytes of the pulled file: $head16"\n'
   + '    [ "$head16" != "53514c69746520666f726d6174203300" ] || { rm -f "$tmp"; fail "the pulled file starts with \'SQLite format 3\': it is not encrypted"; }\n'
   + '    msg=$(sqlite3 "$tmp" "select count(*) from sqlite_master;" 2>&1 || true); rm -f "$tmp"\n'
   + '    echo "$msg" | grep -qi "file is not a database" || fail "plain sqlite3 did not answer \'file is not a database\': $msg"\n'
   + '    echo "ok: the header is not plain, and plain sqlite3 says: file is not a database" ;;\n'],
];

// ---- 2. the artefact guard
const guard = 'scripts/ci/check-no-standin-in-artefacts.ts';
const END = '\n] as const;';
const LINE = "\n  'db-selfcheck', // the E2E-only database self-check of the offline card store (S5-B3): the link fhr-e2e://db-selfcheck and the ids db-selfcheck-pass and db-selfcheck-fail";

const shText = readFileSync(resolve(root, sh), 'utf8');
const gText = readFileSync(resolve(root, guard), 'utf8');
const problems = shEdits.filter(([old]) => shText.split(old).length - 1 !== 1).map(([old]) => `${sh}: expected the old text exactly once: ${old.slice(0, 70)}`);
const start = gText.indexOf('export const MARKERS = [');
const end = start < 0 ? -1 : gText.indexOf(END, start);
if (start < 0 || end < 0 || gText.split(END).length - 1 !== 1) problems.push(`${guard}: the MARKERS list was not found exactly once`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
const already = gText.slice(start, end).includes("'db-selfcheck'");
if (check) { process.stdout.write(`ok: every old text is found exactly once${already ? '; the marker is already there' : ''}\n`); process.exit(0); }
writeFileSync(resolve(root, sh), shEdits.reduce((t, [old, neu]) => t.replace(old, () => neu), shText));
process.stdout.write(`amended ${sh}\n`);
if (already) process.stdout.write('already there: no marker change\n');
else { writeFileSync(resolve(root, guard), gText.slice(0, end) + LINE + gText.slice(end)); process.stdout.write(`amended ${guard}\n`); }
