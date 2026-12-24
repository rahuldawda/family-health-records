#!/usr/bin/env bash
# DIAGNOSIS ONLY (branch ci/diag-typed-words, never merged). Sourced by run-maestro.sh. STORY-114: typed words that never reach the reason field. Synthetic data only.
DIAG_WORDS="Made up test words"

diag_prefix() { # the value sheet of the HDL value, by the list's way in
  cat << 'YAML'
appId: dev.fhr.app
---
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/open-trends.yaml }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: trends-row-HDL_C } }
- tapOn: { id: trends-row-HDL_C }
- extendedWaitUntil: { visible: { id: trend-title }, timeout: 60000 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: trend-list-toggle-1 } }
- tapOn: { id: trend-list-toggle-1 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: "trend-row-change-${HDL_ID}" } }
- tapOn: { id: "trend-row-change-${HDL_ID}" }
- extendedWaitUntil: { visible: { id: value-sheet }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: value-loading }, timeout: 30000 }
YAML
}

diag_to_other() { # from the value view to "Something else", as the STORY-114 flow goes
  down value-correct; echo '- tapOn: { id: value-correct }'
  echo '- extendedWaitUntil: { visible: { id: correct-title }, timeout: 15000 }'
  down correct-field; echo '- tapOn: { id: correct-field }'; echo '- eraseText: 20'; echo '- inputText: "39"'
  down correct-next; echo '- tapOn: { id: correct-next }'
  echo '- extendedWaitUntil: { visible: { id: reason-title }, timeout: 15000 }'
  down reason-option-other; hit_now kbdbefore; echo '- tapOn: { id: reason-option-other }'; hit_now kbd/multiline
}

diag_check() { # $1: regex the field must hold, $2: commands (indented YAML list) when it does, $3: when it does not
  cat << YAML
- evalScript: \${output.has = false}
- extendedWaitUntil: { visible: { id: reason-text, text: "$1" }, timeout: 6000, optional: true }
- runFlow:
    when: { visible: { id: reason-text, text: "$1" } }
    commands:
      - evalScript: \${output.has = true}
- runFlow:
    when: { true: "\${output.has}" }
    commands:
$2
- runFlow:
    when: { true: "\${!output.has}" }
    commands:
$3
YAML
}

down() { printf -- '- repeat: { times: 8, while: { notVisible: { id: %s } }, commands: [ { swipe: { start: "50%%, 28%%", end: "50%%, 14%%" } } ] }\n' "$1"; find_sheet "$1"; }
up() { printf -- '- repeat: { times: 8, while: { notVisible: { id: %s } }, commands: [ { swipe: { start: "50%%, 24%%", end: "50%%, 38%%" } } ] }\n' "$1"; find_sheet "$1"; }
hit_now() { printf -- '- runScript: { file: diag/hit.js, env: { WHAT: "%s" } }\n' "$1"; }
diag_hit() { printf '      - runScript: { file: diag/hit.js, env: { WHAT: "%s" } }\n' "$1"; }
find_sheet() { printf -- '- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: %s } }\n' "$1"; }
indent() { sed 's/^/      /'; }

# What is done on a loss, in order: the host captures (before anything is touched), taps real soft keys, sends `input text`, hides the keyboard and taps the field again, mounts a new field.
diag_on_loss() { # $1: variant
  diag_hit "lost/$1"
  diag_hit softkeys
  diag_check '.*[Xx]yz.*' "$(diag_hit result/softkeys-arrived)" "$(diag_hit result/softkeys-LOST)" | indent
  diag_hit adbtext
  diag_check '.*qqq.*' "$(diag_hit result/adbtext-arrived)" "$(diag_hit result/adbtext-LOST)" | indent
  diag_hit hidekeyboard
  { find_sheet reason-text; echo '- tapOn: { id: reason-text }'; echo '- inputText: " again"'; } | indent
  diag_check '.*[Aa]gain.*' "$(diag_hit result/retap-arrived)" "$(diag_hit result/retap-LOST)" | indent
  { echo '- runFlow: { file: subflows/find-on-home.yaml, env: { ID: reason-option-read_wrong } }'; echo '- tapOn: { id: reason-option-read_wrong }'
    echo '- runFlow: { file: subflows/find-on-home.yaml, env: { ID: reason-option-other } }'; echo '- tapOn: { id: reason-option-other }'; echo '- inputText: "Remount words"'; find_sheet reason-text; } | indent
  diag_check '.*[Rr]emount words.*' "$(diag_hit result/remount-arrived)" "$(diag_hit result/remount-LOST)" | indent
}

diag_flow() { # $1: variant (at-once, wait, save-first), $2: times
  diag_prefix
  echo "- repeat:"
  echo "    times: $2"
  echo "    commands:"
  {
    diag_to_other
    case "$1" in
      wait) echo '- extendedWaitUntil: { visible: { id: diag-nothing }, timeout: 5000, optional: true }' ;;
      save-first)
        down reason-text; down reason-text-note; down reason-save
        echo '- tapOn: { id: reason-save }'
        up reason-text-error
        echo '- assertVisible: { id: reason-text-error, text: "Write a few words." }'
        up reason-text
        echo '- tapOn: { id: reason-text }' ;;
    esac
    echo "- inputText: \"${DIAG_WORDS}\""
    find_sheet reason-text
    diag_check "${DIAG_WORDS}" "$(diag_hit ok)" "$(diag_on_loss "$1")"
    down reason-cancel
    echo '- tapOn: { id: reason-cancel }'
    down correct-cancel
    echo '- tapOn: { id: correct-cancel }'
    echo '- extendedWaitUntil: { visible: { id: value-title }, timeout: 15000 }'
  } | indent
}

diag_count() { grep -c "^$1 $2\$" "${DIAG_DIR}/counts.txt" 2> /dev/null || true; }

# The review screen's "Change this value" field (ReviewField, autoFocus, number keyboard). at-once: type into the field as it comes up. tap: scroll the sheet, tap the field, erase, type, as STORY-014 does.
diag_review_flow() { # $1: review-at-once or review-tap, $2: times
  cat << 'YAML'
appId: dev.fhr.app
---
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: review-card-check } }
- tapOn: { id: review-card-check }
- extendedWaitUntil: { visible: { id: review-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-loading }, timeout: 30000 }
- runFlow: { file: subflows/find-on-screen.yaml, env: { ID: review-start } }
- tapOn: { id: review-start }
- extendedWaitUntil: { visible: { id: review-check-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-crop-loading }, timeout: 60000 }
YAML
  echo "- repeat:"
  echo "    times: $2"
  echo "    commands:"
  {
    cat << 'YAML'
- scrollUntilVisible: { element: { id: review-no }, direction: DOWN, centerElement: true, timeout: 20000 }
- extendedWaitUntil: { visible: { id: review-no, enabled: true }, timeout: 60000 }
- tapOn: { id: review-no }
- extendedWaitUntil: { visible: { id: review-change }, timeout: 15000 }
YAML
    hit_now kbd/number
    if [ "$1" = review-tap ]; then
      for id in review-change-title review-change-value; do printf -- '- runFlow: { file: subflows/find-above-keyboard.yaml, env: { ID: %s } }\n' "${id}"; done
      echo '- tapOn: { id: review-change-value }'
      echo '- eraseText: 20'
    fi
    echo '- inputText: "77"'
    echo '- runFlow: { file: subflows/find-above-keyboard.yaml, env: { ID: review-change-value } }'
    local want='.*77.*'
    [ "$1" = review-tap ] && want='77'
    printf '%s\n' '- evalScript: ${output.has = false}' "- extendedWaitUntil: { visible: { id: review-change-value, text: \"${want}\" }, timeout: 6000, optional: true }" \
      "- runFlow:" "    when: { visible: { id: review-change-value, text: \"${want}\" } }" "    commands:" '      - evalScript: ${output.has = true}' \
      "- runFlow:" '    when: { true: "${output.has}" }' "    commands:"
    diag_hit ok
    printf '%s\n' "- runFlow:" '    when: { true: "${!output.has}" }' "    commands:"
    diag_hit "lost/$1"
    diag_hit adbtext
    printf '%s\n' '      - evalScript: ${output.has = false}' '      - runFlow:' '          when: { visible: { id: review-change-value, text: ".*99.*" } }' '          commands:' '            - evalScript: ${output.has = true}'
    printf '%s\n' '      - runFlow:' '          when: { true: "${output.has}" }' '          commands:'; diag_hit result/adbtext-arrived | indent
    printf '%s\n' '      - runFlow:' '          when: { true: "${!output.has}" }' '          commands:'; diag_hit result/adbtext-LOST | indent
    echo '- tapOn: { id: review-change-cancel }'
    echo '- extendedWaitUntil: { notVisible: { id: review-change }, timeout: 15000 }'
  } | indent
}

# "Type a word instead": the number field is left and taken again while the keyboard changes to letters (CorrectionSheet.tsx), and a word is typed at once.
diag_word_flow() { # $1: times
  diag_prefix
  echo "- repeat:"
  echo "    times: $1"
  echo "    commands:"
  {
    down value-correct; echo '- tapOn: { id: value-correct }'
    echo '- extendedWaitUntil: { visible: { id: correct-title }, timeout: 15000 }'
    down correct-field; echo '- tapOn: { id: correct-field }'
    down correct-word; echo '- tapOn: { id: correct-word }'
    hit_now kbd/text
    echo '- inputText: "Nil"'
    up correct-field
    printf '%s\n' '- evalScript: ${output.has = false}' '- extendedWaitUntil: { visible: { id: correct-field, text: ".*Nil.*" }, timeout: 6000, optional: true }' \
      "- runFlow:" '    when: { visible: { id: correct-field, text: ".*Nil.*" } }' "    commands:" '      - evalScript: ${output.has = true}' \
      "- runFlow:" '    when: { true: "${output.has}" }' "    commands:"
    diag_hit ok
    printf '%s\n' "- runFlow:" '    when: { true: "${!output.has}" }' "    commands:"
    diag_hit lost/type-word
    for way in softkeys:'.*[Xx]yz.*' adbtext:'.*qqq.*'; do
      diag_hit "${way%%:*}"
      printf '%s\n' '      - evalScript: ${output.has = false}' '      - runFlow:' "          when: { visible: { id: correct-field, text: \"${way#*:}\" } }" '          commands:' '            - evalScript: ${output.has = true}' \
        '      - runFlow:' '          when: { true: "${output.has}" }' '          commands:'; diag_hit "result/${way%%:*}-arrived" | indent
      printf '%s\n' '      - runFlow:' '          when: { true: "${!output.has}" }' '          commands:'; diag_hit "result/${way%%:*}-LOST" | indent
    done
    down correct-cancel; echo '- tapOn: { id: correct-cancel }'
    echo '- extendedWaitUntil: { visible: { id: value-title }, timeout: 15000 }'
  } | indent
}

# One variant of one APK. Rounds of a few tries, so that a stopped step costs little; no new round when the time budget would be passed, so no job comes near a limit.
diag_run() { # $1: font scale, $2: variant, $3: tries wanted
  local label="${APK_LABEL}-font$1-$2" left="$3" round=0 done_n=0 started=${SECONDS} last=0 want t0
  adb shell settings put system font_scale "$1"
  curl -fsS "http://127.0.0.1:8790/label/${label}" > /dev/null
  while [ "${left}" -gt 0 ] && [ "${round}" -lt 12 ] && [ $((SECONDS - started + last)) -lt "${DIAG_BUDGET:-2700}" ]; do
    round=$((round + 1)); want=$((left < 3 ? left : 3)); t0=${SECONDS}
    case "$2" in
      review-*) seed_review seed-review; diag_review_flow "$2" "${want}" > e2e/mobile/DIAG-loop.yaml ;;
      type-word) s114_seed seed-review; diag_word_flow "${want}" > e2e/mobile/DIAG-loop.yaml ;;
      *) s114_seed seed-review; diag_flow "$2" "${want}" > e2e/mobile/DIAG-loop.yaml ;;
    esac
    FLOW_TIMEOUT=1200 run_flow "DIAG-loop" -e "HDL_ID=${HDL_ID:-}" || echo "DIAG ${label}: the loop stopped on a step (round ${round})"
    last=$((SECONDS - t0))
    done_n=$(($(diag_count "${label}" ok) + $(diag_count "${label}" lost)))
    left=$(($3 - done_n))
    echo "::notice title=DIAG RESULT ${label}::round ${round}: tries ${done_n} of $3, lost $(diag_count "${label}" lost), $((SECONDS - started)) s"
    echo "DIAG RESULT ${label}: tries ${done_n} of $3, lost $(diag_count "${label}" lost), keyboard opened by itself yes $(diag_count "${label}" kbd-yes) no $(diag_count "${label}" kbd-no) (round ${round})"
  done
  [ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "DIAG RESULT ${label}: tries ${done_n} of $3, lost $(diag_count "${label}" lost), keyboard yes $(diag_count "${label}" kbd-yes) no $(diag_count "${label}" kbd-no)" >> "${GITHUB_STEP_SUMMARY}"
}

# Where Gboard's letter keys are, and the positive control: taps on them reach a healthy field. Without it "soft keys lost" would mean nothing.
diag_keys() {
  s114_seed seed-review
  { diag_prefix; diag_to_other; find_sheet reason-text; } > e2e/mobile/DIAG-keys.yaml
  FLOW_TIMEOUT=600 run_flow "DIAG-keys" -e "HDL_ID=${HDL_ID}" || { echo "DIAG keys: the setup flow failed"; return 0; }
  sleep 3
  adb shell uiautomator dump --windows /sdcard/w.xml || true
  adb shell cat /sdcard/w.xml | sed 's/></>\n</g' > "${DIAG_DIR}/w.xml"
  echo "::group::DIAG keyboard open: windows"; cat "${DIAG_DIR}/w.xml"; echo "::endgroup::"
  node -e '
    const fs = require("node:fs"); const keys = {};
    for (const n of fs.readFileSync(process.argv[1], "utf8").match(/<node [^>]*>/g) ?? []) {
      const d = /content-desc="([a-z])"/i.exec(n) ?? / text="([a-z])"/i.exec(n); const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n);
      if (d && b && /inputmethod/.test(n)) keys[d[1].toLowerCase()] = [Math.round((+b[1] + +b[3]) / 2), Math.round((+b[2] + +b[4]) / 2)];
    }
    console.log("DIAG keys found: " + Object.keys(keys).length + " " + JSON.stringify(keys));
    if (keys.x && keys.y && keys.z) fs.writeFileSync(process.argv[2], JSON.stringify(keys));' "${DIAG_DIR}/w.xml" "${DIAG_DIR}/keys.json"
  curl -fsS "http://127.0.0.1:8790/softkeys" > /dev/null
  adb shell uiautomator dump /sdcard/a.xml > /dev/null || true
  echo "DIAG CONTROL, field after soft taps: $(adb shell cat /sdcard/a.xml | grep -o '<node [^>]*resource-id="reason-text"[^>]*>' | grep -o ' text="[^"]*"')"
  echo "::group::DIAG control screencap"; adb exec-out screencap -p | base64 -w 200; echo "::endgroup::"
  # a healthy session for comparison with a lost one
  echo "::group::DIAG control dumpsys input_method (healthy)"; adb shell dumpsys input_method; echo "::endgroup::"
}

# The keyboard of "No, change it": Maestro only brings the app to the review check screen; diag-kbd.mjs does the rest with adb alone.
diag_kbd() {
  local rc=0 seed=seed-review
  [ "${DIAG_LOOK}" != calm ] || seed=seed-review-calm
  adb shell settings put system font_scale "${DIAG_SCALE}"
  seed_review "${seed}"
  cat > e2e/mobile/DIAG-open.yaml << 'YAML'
appId: dev.fhr.app
---
- runFlow: { file: subflows/sign-in-as.yaml, env: { WHO: owner } }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: review-card-check } }
- tapOn: { id: review-card-check }
- extendedWaitUntil: { visible: { id: review-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-loading }, timeout: 30000 }
- runFlow: { file: subflows/find-on-screen.yaml, env: { ID: review-start } }
- tapOn: { id: review-start }
- extendedWaitUntil: { visible: { id: review-check-title }, timeout: 30000 }
- extendedWaitUntil: { notVisible: { id: review-crop-loading }, timeout: 60000 }
YAML
  FLOW_TIMEOUT=600 run_flow "DIAG-open" || { echo "::error title=DIAG kbd::the flow to the check screen failed"; return 1; }
  timeout 2400 node scripts/ci/diag-kbd.mjs || rc=1
  adb shell settings put system font_scale 1.0
  return "${rc}"
}

# The reason field's keyboard: Maestro only opens a value's sheet; diag-reason.mjs does the rest with adb alone.
diag_reason() {
  local rc=0
  adb shell settings put system font_scale "${DIAG_SCALE}"
  s114_seed seed-review
  diag_prefix > e2e/mobile/DIAG-open.yaml
  FLOW_TIMEOUT=600 run_flow "DIAG-open" -e "HDL_ID=${HDL_ID}" || { echo "::error title=DIAG reason::the flow to the value sheet failed"; return 1; }
  timeout 3000 node scripts/ci/diag-reason.mjs || rc=1
  adb shell settings put system font_scale 1.0
  return "${rc}"
}

group_diag_typed() {
  export DIAG_DIR="${MAESTRO_OUT}/diag"; mkdir -p "${DIAG_DIR}"; : > "${DIAG_DIR}/counts.txt"
  case "${DIAG_VARIANT}" in
    kbd) diag_kbd; return $? ;;
    reason) diag_reason; return $? ;;
    reason-final) export DIAG_SAVEFIRST=no; diag_reason; return $? ;;
  esac
  node scripts/ci/diag-typed-server.mjs &
  local server=$!
  sleep 2
  adb shell settings put system font_scale "${DIAG_SCALE}"
  # the letter keys are only needed where the soft-key check runs (the reason field)
  case "${DIAG_VARIANT}" in review-*) ;; *) diag_keys ;; esac
  diag_run "${DIAG_SCALE}" "${DIAG_VARIANT}" "${DIAG_TRIES}"
  local label="${APK_LABEL}-font${DIAG_SCALE}-${DIAG_VARIANT}" rc=0
  # asserted on the fix: the keyboard opens by itself (on the base it is only counted)
  [ "${APK_LABEL}" != fix ] || [ "$(diag_count "${label}" kbd-no)" = 0 ] || { echo "::error title=The keyboard did not open by itself::${label}: $(diag_count "${label}" kbd-no) times"; rc=1; }
  adb shell settings put system font_scale 1.0
  kill "${server}" 2> /dev/null || true
  echo "::group::DIAG counts"; sort "${DIAG_DIR}/counts.txt" | uniq -c; echo "::endgroup::"
  return "${rc}"
}
