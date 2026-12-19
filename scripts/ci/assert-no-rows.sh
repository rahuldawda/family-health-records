#!/usr/bin/env bash
# STORY-091 AC3 on Android, run by run-maestro.sh after STORY-091-consent.yaml: zero auth user, account, profile, membership,
# claim and consent rows. usage: assert-no-rows.sh <email>
set -euo pipefail
exec node "$(dirname "${BASH_SOURCE[0]}")/maestro-seed.ts" assert-no-rows "${1:?usage: assert-no-rows.sh <email>}"
