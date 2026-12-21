#!/bin/sh
# STORY-080 AC3 and AC4, security R6.5 (S5-B3, Android): the driver of the sign-out wipe on an emulator. UNRUN until the build exists.
# Part A signs in and saves the card, then signs out; the disk is checked BEFORE anything else happens; part B signs in as another account and looks for the first one's card.
# Env: WHO_A, NAME_A, WHO_B (see the two flows). Run from the repo root.
set -e
maestro test e2e/mobile/STORY-080-signout-wipe-a.yaml -e WHO_A="$WHO_A" -e NAME_A="$NAME_A"
sh e2e/mobile/STORY-051-device-checks.sh wiped
maestro test e2e/mobile/STORY-080-signout-wipe-b.yaml -e WHO_B="$WHO_B" -e NAME_A="$NAME_A"
sh e2e/mobile/STORY-051-device-checks.sh wiped
echo "ok: STORY-080 sign-out wipe"
