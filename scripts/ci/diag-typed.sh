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
  cat << 'YAML'
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: value-correct } }
- tapOn: { id: value-correct }
- extendedWaitUntil: { visible: { id: correct-title }, timeout: 15000 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: correct-field } }
- tapOn: { id: correct-field }
- eraseText: 20
- inputText: "39"
- runFlow: { file: subflows/find-in-sheet.yaml, env: { ID: correct-next } }
- tapOn: { id: correct-next }
- extendedWaitUntil: { visible: { id: reason-title }, timeout: 15000 }
- runFlow: { file: subflows/find-on-home.yaml, env: { ID: reason-option-other } }
- tapOn: { id: reason-option-other }
YAML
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
        find_sheet reason-text; find_sheet reason-text-note; find_sheet reason-save
        echo '- tapOn: { id: reason-save }'
        find_sheet reason-text-error
        echo '- assertVisible: { id: reason-text-error, text: "Write a few words." }'
        find_sheet reason-text
        echo '- tapOn: { id: reason-text }' ;;
    esac
    echo "- inputText: \"${DIAG_WORDS}\""
    find_sheet reason-text
    diag_check "${DIAG_WORDS}" "$(diag_hit ok)" "$(diag_on_loss "$1")"
    find_sheet reason-cancel
    echo '- tapOn: { id: reason-cancel }'
    find_sheet correct-cancel
    echo '- tapOn: { id: correct-cancel }'
    echo '- extendedWaitUntil: { visible: { id: value-title }, timeout: 15000 }'
  } | indent
}

diag_count() { grep -c "^$1 $2\$" "${DIAG_DIR}/counts.txt" 2> /dev/null || true; }

diag_run() { # $1: font scale, $2: variant, $3: tries wanted
  local label="${APK_LABEL}-font$1-$2" left="$3" round done_n
  adb shell settings put system font_scale "$1"
  curl -fsS "http://127.0.0.1:8790/label/${label}" > /dev/null
  for round in 1 2 3 4; do
    [ "${left}" -gt 0 ] || break
    s114_seed seed-review
    diag_flow "$2" "${left}" > "e2e/mobile/DIAG-loop.yaml"
    FLOW_TIMEOUT=4500 run_flow "DIAG-loop" -e "HDL_ID=${HDL_ID}" || echo "DIAG ${label}: the loop stopped on a step (round ${round})"
    done_n=$(($(diag_count "${label}" ok) + $(diag_count "${label}" lost)))
    left=$(($3 - done_n))
    echo "DIAG PROGRESS ${label}: tries ${done_n}, lost $(diag_count "${label}" lost)"
  done
  echo "DIAG RESULT ${label}: tries $(($(diag_count "${label}" ok) + $(diag_count "${label}" lost))) of $3, lost $(diag_count "${label}" lost)"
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

group_diag_typed() {
  export DIAG_DIR="${MAESTRO_OUT}/diag"; mkdir -p "${DIAG_DIR}"; : > "${DIAG_DIR}/counts.txt"
  node scripts/ci/diag-typed-server.mjs &
  local server=$!
  sleep 2
  adb shell settings put system font_scale 2.0
  diag_keys
  diag_run 2.0 save-first 36
  diag_run 2.0 at-once 16
  diag_run 2.0 wait 16
  diag_run 1.0 save-first 12
  adb shell settings put system font_scale 1.0
  kill "${server}" 2> /dev/null || true
  echo "::group::DIAG counts"; sort "${DIAG_DIR}/counts.txt" | uniq -c; echo "::endgroup::"
}
