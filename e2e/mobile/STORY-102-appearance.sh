#!/bin/sh
# STORY-102 AC6, AC15 (Android): the night-mode and cold-start matrix. UNRUN until an emulator job runs it (API 31 or newer). Run from the repo root, owner seeded and set up.
set -e
trap 'adb shell cmd uimode night no >/dev/null 2>&1 || true' EXIT
adb shell cmd uimode night no
maestro test e2e/mobile/STORY-102-appearance.yaml
for palette in green wine blue graphite; do
  for mode in system light dark; do
    maestro test e2e/mobile/STORY-102-choose.yaml -e PALETTE="$palette" -e MODE="$mode"
    for night in no yes; do
      adb shell cmd uimode night "$night"
      if [ "$mode" = system ]; then resolved=$([ "$night" = yes ] && echo dark || echo light); else resolved=$mode; fi
      maestro test e2e/mobile/STORY-102-cold-start.yaml -e EXPECT="$palette-$mode-$resolved"
    done
    adb shell cmd uimode night no
  done
done
# the device switches while the app is open (Same as device)
maestro test e2e/mobile/STORY-102-choose.yaml -e PALETTE=green -e MODE=system
maestro test e2e/mobile/STORY-102-cold-start.yaml -e EXPECT="green-system-light"
adb shell cmd uimode night yes
maestro test e2e/mobile/STORY-102-open-state.yaml -e EXPECT="green-system-dark"
