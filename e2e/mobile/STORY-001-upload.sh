#!/bin/sh
# STORY-001 AC1, AC3, STORY-006 AC4, STORY-007 AC7 and security S5-A7 R3 (Android): the driver of the upload flows on an emulator. UNRUN until the build exists. Run from the repo root.
# Env: WHO, PERSON_ID (the owner's stand-in identity and profile), VIEWER (a viewer identity), SIZES, REMOVED, KEPT (see the flows), PSQL, OWNER_PROFILE (see the device checks).
set -e
adb push fixtures/reports/fx22-digital-pdf-text-layer/report.pdf /sdcard/Download/fhr-fixture-report.pdf >/dev/null
adb push fixtures/reports/fx21-scanned-pdf-no-text-layer/report.pdf /sdcard/Download/fhr-fixture-scan.pdf >/dev/null
adb push fixtures/reports/fx18-cover-summary-blank-removed-digital/report.pdf /sdcard/Download/fhr-fixture-removal.pdf >/dev/null
adb push fixtures/reports/fx20-phone-photo-jpeg/report.jpg /sdcard/Pictures/fhr-photo-1.jpg >/dev/null
adb push fixtures/reports/fx20-phone-photo-jpeg/degraded/dim-photo.jpg /sdcard/Pictures/fhr-photo-2.jpg >/dev/null
adb push fixtures/reports/fx20-phone-photo-jpeg/degraded/low-dpi.jpg /sdcard/Pictures/fhr-photo-3.jpg >/dev/null
sh e2e/mobile/STORY-001-upload-device-checks.sh perms
# the log of every flow below, recorded as one stream: a dump at the end holds only what came after the last clear
export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded
adb logcat -c || true
log=$(mktemp)
stream=$(bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_start "$@"' logcat "$log")
trap 'bash -c '\''. scripts/ci/logcat-proof.sh && logcat_stream_stop "$@"'\'' logcat "$stream"; rm -f "$log" "$log.err"' EXIT
trap 'exit 1' HUP INT TERM
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "s001-start-$$" || { echo "FAIL: the recorded log has no start mark" >&2; exit 1; }
maestro test e2e/mobile/STORY-001-upload-file.yaml -e WHO="$WHO" -e PERSON_ID="$PERSON_ID"
sh e2e/mobile/STORY-001-upload-device-checks.sh inbox
maestro test e2e/mobile/STORY-006-optimise.yaml -e WHO="$WHO" -e PERSON_ID="$PERSON_ID" -e SIZES="$SIZES"
sh e2e/mobile/STORY-001-upload-device-checks.sh inbox
maestro test e2e/mobile/STORY-007-page-removal.yaml -e WHO="$WHO" -e PERSON_ID="$PERSON_ID" -e REMOVED="$REMOVED" -e KEPT="$KEPT"
sh e2e/mobile/STORY-001-upload-device-checks.sh inbox
$PSQL -c "delete from public.lab_values where profile_id = '$OWNER_PROFILE'; delete from public.documents where profile_id = '$OWNER_PROFILE'" >/dev/null # AC3 is judged on a clean profile: exactly one document of three pages
maestro test e2e/mobile/STORY-001-upload-photos.yaml -e WHO="$WHO" -e PERSON_ID="$PERSON_ID"
sh e2e/mobile/STORY-001-upload-device-checks.sh rows
sh e2e/mobile/STORY-001-upload-device-checks.sh inbox
maestro test e2e/mobile/STORY-001-upload-viewer.yaml -e WHO="$VIEWER"
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_mark "$@"' logcat "$log" "s001-end-$$" || { echo "FAIL: the recorded log has no end mark" >&2; exit 1; }
bash -c '. scripts/ci/logcat-proof.sh && logcat_stream_check "$@"' logcat "$log" "$stream" || { echo "FAIL: the log was not recorded whole" >&2; exit 1; }
LOG="$log" sh e2e/mobile/STORY-001-upload-device-checks.sh logs
echo "ok: STORY-001 upload flows"
