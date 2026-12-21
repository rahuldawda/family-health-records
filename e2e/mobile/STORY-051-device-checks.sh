#!/bin/sh
# STORY-051, STORY-080 and security R1, R2, R3, R5, R6, R7 (S5-B3, Android): the checks that only a device can make, through adb and run-as. UNRUN until the build exists. They print what they saw (the PR pastes it) and
# exit 1 on the first failure. Needs an emulator or a device with a DEBUG or E2E build of dev.fhr.app (run-as), the card already saved once (a card opened online), and a plain sqlite3 on the host for `keyed`.
#   sh e2e/mobile/STORY-051-device-checks.sh <step>     steps: encrypted | keyed | prefs | backup | wiped | damaged | permissions
# The database sits in the no-backup directory: files/../no_backup/ of the app (getNoBackupFilesDir), file emergency-cards.db (store module DB_FILE).
# Env: PKG (default dev.fhr.app). The key is never exported, read or passed in: the wrong-key and right-key proof is the app's own self-check (e2e/mobile/STORY-051-db-selfcheck.yaml).
PKG="${PKG:-dev.fhr.app}"
DIR="no_backup"
DB="emergency-cards.db"
fail() { echo "FAIL: $*" >&2; exit 1; }
as_app() { adb shell run-as "$PKG" "$@"; }

case "$1" in
  encrypted)  # R1.3: the file is not a plain SQLite file, and cipher_version is non-empty
    as_app ls "$DIR" | grep -q "^$DB$" || fail "no $DB in $DIR"
    head16=$(as_app dd if="$DIR/$DB" bs=16 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n')
    echo "first 16 bytes: $head16"
    [ "$head16" != "53514c69746520666f726d6174203300" ] || fail "the file starts with 'SQLite format 3': it is not encrypted"
    echo "ok: the header is not the plain SQLite header" ;;
  keyed)      # R1.3: the pulled file is not a database to anything without the key (the key itself is never read here)
    tmp="${TMPDIR:-/tmp}/fhr-store.db"
    adb exec-out run-as "$PKG" cat "$DIR/$DB" > "$tmp" || fail "cannot read the file"
    head16=$(dd if="$tmp" bs=16 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n')
    echo "first 16 bytes of the pulled file: $head16"
    [ "$head16" != "53514c69746520666f726d6174203300" ] || { rm -f "$tmp"; fail "the pulled file starts with 'SQLite format 3': it is not encrypted"; }
    msg=$(sqlite3 "$tmp" "select count(*) from sqlite_master;" 2>&1 || true); rm -f "$tmp"
    echo "$msg" | grep -qi "file is not a database" || fail "plain sqlite3 did not answer 'file is not a database': $msg"
    echo "ok: the header is not plain, and plain sqlite3 says: file is not a database" ;;
  prefs)      # R2.5: the SecureStore preferences file holds no 64-hex string
    out=$(as_app cat shared_prefs/SecureStore.xml 2>/dev/null || true)
    echo "$out" | grep -Eq '[0-9a-fA-F]{64}' && fail "a 64-hex string is in the SecureStore preferences"
    echo "ok: no 64-hex string in shared_prefs/SecureStore.xml" ;;
  backup)     # R3: the manifest and the data-extraction rules
    apk=$(adb shell pm path "$PKG" | head -1 | sed 's/package://'); adb pull "$apk" "${TMPDIR:-/tmp}/fhr.apk" >/dev/null || fail "cannot pull the apk"
    aapt2 dump xmltree --file AndroidManifest.xml "${TMPDIR:-/tmp}/fhr.apk" | grep -E "allowBackup|dataExtractionRules"
    aapt2 dump xmltree --file AndroidManifest.xml "${TMPDIR:-/tmp}/fhr.apk" | grep -q "allowBackup.*false\|allowBackup.*0x0" || fail "allowBackup is not false"
    aapt2 dump xmltree --file AndroidManifest.xml "${TMPDIR:-/tmp}/fhr.apk" | grep -q dataExtractionRules || fail "no dataExtractionRules"
    echo "ok: allowBackup false and dataExtractionRules set"; rm -f "${TMPDIR:-/tmp}/fhr.apk" ;;
  wiped)      # R6.5 / STORY-080 AC4: after sign-out nothing of the feature is on disk
    left=$(as_app ls "$DIR" 2>/dev/null | grep "^$DB" || true)
    [ -z "$left" ] || fail "files left after sign-out: $left"
    as_app test -e "$DIR/emergency-wipe-pending" && fail "the wipe marker is still there"
    out=$(as_app cat shared_prefs/SecureStore.xml 2>/dev/null || true); echo "$out" | grep -qi "offline_store_key" && fail "the key entry is still in SecureStore"
    echo "ok: no database file, no sidecar, no marker, no key entry" ;;
  damaged)    # R5.4: overwrite bytes in the middle of the file; the app must show the state and not crash (run the flow after)
    as_app dd if=/dev/urandom of="$DIR/$DB" bs=1 seek=2048 count=512 conv=notrunc 2>/dev/null || fail "cannot overwrite"
    echo "ok: 512 bytes overwritten at offset 2048" ;;
  permissions) # R7.3: no CALL_PHONE in the installed app
    adb shell dumpsys package "$PKG" | grep -q "android.permission.CALL_PHONE" && fail "CALL_PHONE is requested or granted"
    echo "ok: CALL_PHONE is not requested" ;;
  *) echo "usage: $0 encrypted|keyed|prefs|backup|wiped|damaged|permissions" >&2; exit 2 ;;
esac
