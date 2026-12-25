#!/usr/bin/env bash
# The release build carries the real package id (apps/mobile/package-id.ts) and every other CI job builds the test id, so without this a fault in what is generated for the real one would show
# only on release day. "in" is a Kotlin keyword: prebuild must write `package `in`....`. Generates the release project and compiles the app's Kotlin and Java; no JS bundle, APK or signing secret.
# Run it after the job's own APK is finished with: `--clean` replaces apps/mobile/android.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "${root}"
unset EXPO_PUBLIC_E2E_STANDIN

id="$(node -e "import('./apps/mobile/package-id.ts').then((m) => process.stdout.write(m.RELEASE_PACKAGE_ID))")"
pnpm --filter @fhr/mobile run prebuild:android

gradle=apps/mobile/android/app/build.gradle
grep -qE "applicationId ['\"]${id}['\"]" "${gradle}" || { echo "::error title=Release package id::${gradle} does not set applicationId ${id}"; exit 1; }
activity="apps/mobile/android/app/src/main/java/${id//.//}/MainActivity.kt"
[ -f "${activity}" ] || { echo "::error title=Release package id::${activity} was not generated"; exit 1; }
grep -m1 '^package ' "${activity}"

cd apps/mobile/android
bash "${root}/scripts/ci/retry.sh" --label gradle-release-id --class network --delay 60 -- ./gradlew :app:compileReleaseKotlin :app:compileReleaseJavaWithJavac --no-daemon --build-cache --console=plain -PreactNativeArchitectures=x86_64
echo "compiled the release variant as ${id}"
