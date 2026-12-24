#!/usr/bin/env bash
# What the device showed when a flow of a driver script failed, taken by the `maestro` shim before it returns: the driver goes on with other flows, which clear the log and the app, and the dump_diagnostics
# that runs after the whole script shows their state (job 159459302144: the app lines printed for STORY-009-font-scale began three minutes after it failed). Event names, codes, counts, resource ids and
# bounds only, with dump_diagnostics' filters; no text of any node. A script of its own because the shim runs under `sh`, which does not pass exported bash functions on. Never fails the caller.
# Usage: failed-flow-snapshot.sh <flow name>
set -u
echo "::group::at the moment of failure: ${1:-unknown flow}"
echo "--- device time: $(adb shell date +%H:%M:%S 2> /dev/null | tr -d '\r')"
echo "--- app log codes (event, errorCode and counts), last 40"
adb logcat -d -s ReactNativeJS:I 2> /dev/null | grep -E '"event":"[a-z0-9_.]+"' | grep -v -E 'eyJ|Bearer' \
  | sed -E 's/t=[A-Za-z0-9_-]{20,}/t=<redacted>/g; s/[A-Za-z0-9_-]{40,}/<redacted>/g; s/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/<email>/g' | tail -n 40
echo "--- screen: resource-id and bounds, at most 100"
# a dump that fails must not leave the screen of an earlier one to be printed as this one
adb shell rm -f /sdcard/ui-failed.xml > /dev/null 2>&1
adb shell uiautomator dump /sdcard/ui-failed.xml > /dev/null 2>&1
adb shell cat /sdcard/ui-failed.xml 2> /dev/null | tr -d '\r' | grep -o '<node [^>]*>' \
  | sed -nE 's/.* resource-id="([^"]+)".* bounds="([^"]*)".*/id=\1 bounds=\2/p' | grep -v -E 'eyJ|Bearer' | head -n 100
adb shell rm -f /sdcard/ui-failed.xml > /dev/null 2>&1
echo "::endgroup::"
exit 0
