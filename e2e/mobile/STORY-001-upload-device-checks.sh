#!/bin/sh
# STORY-001, STORY-006 and security S5-A7 R1, R2, R3, R4, R7 (Android): the checks only a device can make, through adb and run-as. UNRUN until the build exists. They print what they saw and exit 1 on the first failure.
#   sh e2e/mobile/STORY-001-upload-device-checks.sh <step>      steps: perms | inbox | secure | rows | logs
# Needs an emulator or device with an E2E or DEBUG build of dev.fhr.app (run-as). The copies live in files/inbox (security R2); the engines' temporary files are files/engine-* (S5-A5).
# Env: PKG (default dev.fhr.app); for `rows`: PSQL (a psql command line to the local database) and OWNER_PROFILE (the person the flow added for); for `logs`: LOG (the log recorded as a stream over the flows), CANARY (a name the flow's fixture had, default CANARY-name).
PKG="${PKG:-dev.fhr.app}"
fail() { echo "FAIL: $*" >&2; exit 1; }
as_app() { adb shell run-as "$PKG" "$@"; }
case "$1" in
  perms)    # R1.2: none of the storage or media permissions is requested or granted
    out=$(adb shell dumpsys package "$PKG")
    for p in READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_AUDIO READ_MEDIA_VISUAL_USER_SELECTED MANAGE_EXTERNAL_STORAGE ACCESS_MEDIA_LOCATION; do
      echo "$out" | grep -q "android.permission.$p" && fail "android.permission.$p is requested or granted"
    done
    echo "ok: no storage or media permission" ;;
  inbox)    # R3: after a saved, a cancelled or a refused upload, after sign-out, and after a kill and relaunch: nothing is left
    left=$(as_app ls files/inbox 2>/dev/null | wc -l | tr -d ' '); temps=$(as_app ls files 2>/dev/null | grep -c '^engine-' || true)
    echo "files/inbox entries: $left; engine-* files: $temps"
    [ "$left" = "0" ] || fail "files are left in files/inbox"
    [ "$temps" = "0" ] || fail "engine-* temporary files are left"
    echo "ok: the inbox and the engine temporaries are empty" ;;
  secure)   # R7.1: the window of the upload screen carries FLAG_SECURE (run it while the review screen is up)
    # API 36 prints the flags as names without the prefix (SECURE) or as hex (fl=81812100, fl=#81812100, fl=0x81812100). Judge ONLY our window's block of the dump (a block starts at a "Window #" line and
    # holds our package's name): the next window, for example the launcher, must not count. Accept FLAG_SECURE, SECURE as a word, or bit 0x2000 of the first hex fl= value.
    win=$(adb shell dumpsys window windows | awk -v p="$PKG" '/^ *Window #/{w=index($0,p)>0} w')
    [ -n "$win" ] || fail "no window of $PKG in the dump"
    fl=$(printf '%s\n' "$win" | grep -o -E ' fl=(#|0x)?[0-9a-fA-F]+( |$)' | head -n 1 | sed -E 's/^ fl=(#|0x)?//; s/ $//')
    if printf '%s\n' "$win" | grep -q -E 'FLAG_SECURE|[ =]SECURE([ }]|$)'; then :
    elif [ -n "$fl" ] && [ $(( 0x$fl & 0x2000 )) -ne 0 ]; then :
    else fail "the window of $PKG has no FLAG_SECURE on this screen"; fi
    echo "ok: FLAG_SECURE is set on the upload screen" ;;
  rows)     # AC3 and R8: one document of three pages in the picked order, ready, added by the owner; the pages are the kept pages
    n=$($PSQL -At -c "select count(*) from public.documents where profile_id = '$OWNER_PROFILE' and status = 'ready'")
    [ "$n" = "1" ] || fail "expected one ready document, found $n"
    row=$($PSQL -At -c "select page_count, removed_page_count, mime_type from public.documents where profile_id = '$OWNER_PROFILE' and status = 'ready'")
    echo "stored row (page_count|removed|mime): $row"
    case "$row" in "3|0|application/pdf") : ;; *) fail "expected 3 pages, none removed, one PDF: $row" ;; esac
    echo "ok: one document of three pages" ;;
  logs)     # R4: the file name and the uri folder of the fixture are not in logcat
    [ -s "${LOG:-}" ] || { echo "::error title=The file name check could not run::no recorded log, so nothing was checked"; fail "no recorded log"; }
    grep -q -- "${CANARY:-CANARY-name}" "$LOG" && fail "the fixture's name is in logcat"
    live=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\r')
    bash -c '. scripts/ci/logcat-proof.sh && logcat_app_holds "$@"' logcat "$LOG" "$live" fhr-fixture-report fhr-fixture-scan fhr-fixture-removal fhr-photo || fail "the app's log holds a file name of the fixtures, or could not be checked"
    echo "ok: no file name in logcat" ;;
  *) echo "usage: $0 perms|inbox|secure|rows|logs" >&2; exit 2 ;;
esac
