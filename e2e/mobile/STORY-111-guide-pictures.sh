#!/bin/sh
# Throwaway probe (probe/s111-launch, never merge): the driver's set-up and launch step many times in one run.
# A = set-up as in the driver; B = the same, then a wait for a readiness signal; R = A after a reinstall of the APK (run 1 failed right after an install).
PKG=${PKG:-dev.fhr.app}
log=$(mktemp); dbg=$(mktemp -d); stamp=$(mktemp)
trap 'adb shell wm size reset </dev/null || true; adb shell wm density reset </dev/null || true' EXIT
q() { adb shell "$@" </dev/null 2>/dev/null | tr -d '\r'; }
focus() { q dumpsys window | grep -o -m 1 'mCurrentFocus=.*' | cut -c1-160; }
resumed() { q dumpsys activity activities | grep -E -m 1 'topResumedActivity=|mResumedActivity' | sed -E 's/^ +//' | cut -c1-160; }
state() { echo "size [$(q wm size | paste -sd ';' -)] density [$(q wm density | paste -sd ';' -)] $(focus) $(resumed)"; }
ready() {
  t0=$(date +%s); ok=0; n=0
  echo "wait-for-broadcast-idle: $(timeout 40 adb shell am wait-for-broadcast-idle </dev/null 2>&1 | tr -d '\r' | tail -n 1)"
  while [ $(($(date +%s) - t0)) -lt 60 ]; do
    case "$(q wm size) $(q wm density)" in *"Override size: 720x1440"*"Override density: 320"*)
      if focus | grep -qi launcher && resumed | grep -qi launcher; then n=$((n + 1)); else n=0; fi ;;
    *) n=0 ;;
    esac
    [ "$n" -ge 3 ] && { ok=1; break; }
    sleep 1
  done
  echo "ready=$ok after $(($(date +%s) - t0)) s"
}
why() {
  echo "--- maestro output, last 40 lines"; grep -v -E 'eyJ|Bearer' "$log" | tail -n 40 | cut -c1-300
  m=$(find "$dbg" "$HOME/.maestro/tests" -name maestro.log -newer "$stamp" 2>/dev/null | sort | tail -n 1)
  echo "--- maestro.log: $m"
  [ -n "$m" ] && grep -E -A3 'ERROR|Exception|Caused by|FAILED|Unable' "$m" | grep -v -E 'eyJ|Bearer' | cut -c1-300 | head -n 60
  echo "--- adb state: $(adb get-state 2>&1 </dev/null)"
  echo "--- crash buffer, last 40"; adb logcat -d -b crash </dev/null 2>/dev/null | grep -v -E 'eyJ|Bearer' | tail -n 40 | cut -c1-300
  echo "--- system lines on the app and the driver, last 40"
  adb logcat -d </dev/null 2>/dev/null | grep -E 'ActivityManager|ActivityTaskManager|PackageManager|AndroidRuntime|dev\.mobile\.maestro|lowmemorykiller|Zygote' | grep -E 'dev\.fhr\.app|maestro|FATAL|died|Kill|kill' | grep -v -E 'eyJ|Bearer|#t=' | tail -n 40 | cut -c1-300
  bash scripts/ci/failed-flow-snapshot.sh PROBE-launch || true
}
i=0; fa=0; fb=0; fr=0; na=0; nb=0; nr=0
for v in A B A B A B A B A B A B A B R R R R R R; do
  i=$((i + 1))
  adb shell wm size reset </dev/null || true; adb shell wm density reset </dev/null || true
  [ "$v" = R ] && echo "reinstall: $(adb install -r "${APK_PATH}" </dev/null 2>&1 | tail -n 1)"
  adb logcat -c </dev/null 2>/dev/null || true; adb logcat -b crash -c </dev/null 2>/dev/null || true
  adb shell wm size 720x1440 </dev/null
  adb shell wm density 320 </dev/null
  adb shell cmd uimode night no </dev/null
  adb shell settings put system font_scale 1.0 </dev/null
  adb shell am force-stop "$PKG" </dev/null || true
  changed=$(date +%s)
  [ "$v" = B ] && ready
  node scripts/ci/maestro-seed.ts seed >/dev/null || echo "seed failed"
  echo "round $i $v before launch ($(($(date +%s) - changed)) s after the changes): $(state)"
  touch "$stamp"; t=$(date +%s); rc=0
  timeout 150 maestro test --debug-output "$dbg/$i" e2e/mobile/PROBE-launch.yaml >"$log" 2>&1 </dev/null || rc=$?
  echo "round $i $v: exit $rc, $(($(date +%s) - t)) s: $(grep -E 'Launch app|signin-google' "$log" | sed -E 's/^ +//' | paste -sd ';' -)"
  eval "n$(echo $v | tr ABR abr)=\$((n$(echo $v | tr ABR abr) + 1))"
  if [ "$rc" != 0 ]; then
    eval "f$(echo $v | tr ABR abr)=\$((f$(echo $v | tr ABR abr) + 1))"
    echo "PROBE FAILURE round $i $v"; why
  fi
done
echo "PROBE RESULT: A (as now) $fa failed of $na; B (waits for readiness) $fb failed of $nb; R (reinstall, then as now) $fr failed of $nr"
[ $((fa + fb + fr)) = 0 ]
