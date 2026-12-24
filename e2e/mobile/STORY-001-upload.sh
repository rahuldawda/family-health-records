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
sh e2e/mobile/STORY-001-upload-device-checks.sh logs
maestro test e2e/mobile/STORY-001-upload-viewer.yaml -e WHO="$VIEWER"
echo "ok: STORY-001 upload flows"
