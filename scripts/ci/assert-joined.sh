#!/usr/bin/env bash
# STORY-091 on Android, run by run-maestro.sh after the consent flow, whose last steps are the positive path (Back, re-tick, agree,
# join): exactly one auth user, account, profile and membership for the email, and two consent records (privacy_notice and
# family_visibility) carrying the CONSENT_VERSIONS text versions. usage: assert-joined.sh <email>
set -euo pipefail
exec node "$(dirname "${BASH_SOURCE[0]}")/maestro-seed.ts" assert-joined "${1:?usage: assert-joined.sh <email>}"
