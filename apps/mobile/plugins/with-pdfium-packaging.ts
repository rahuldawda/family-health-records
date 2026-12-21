// Android config plugin (every build): makes the PINNED libpdfium.so the one that ships (ADR-010 D3.1). The binding's AAR carries its own libpdfium.so for every ABI; the app keeps the first libpdfium.so
// the merge finds (this module's pinned one comes before the dependencies'), leaves it unstripped so its bytes stay the locked ones, and ships no x86 library at all (x86 is not a shipped ABI).
// UNVERIFIED reading of the merge order: scripts/ci/check-apk-pdfium.mjs proves on every CI run that the built APK holds the locked library on each ABI and no copy of the AAR's.
import { withAppBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

// guava comes in through the binding (io.legere:pdfiumandroid 2.0.1 and 2.0.3 ask for 33.6.0-android, which has GHSA-xxph-c9ww-hj94, CVSS 8.2, fixed in 33.7.2-android; Gradle audit, 20 Dec 2026). The binding uses only
// com.google.common.cache from it, which is stable across 33.x. The pin is forced for every project and every configuration, so the APK holds the fixed version.
export const GUAVA_PIN = 'com.google.guava:guava:33.7.2-android';
export const PACKAGING_MARKER = '// fhr-pdf: pinned libpdfium.so (ADR-010 D3.1)';
export const PACKAGING_BLOCK = `
${PACKAGING_MARKER}
android {
    packaging {
        jniLibs {
            pickFirsts.add('**/libpdfium.so')
            keepDebugSymbols.add('**/libpdfium.so')
            excludes.add('lib/x86/**')
        }
    }
}
rootProject.allprojects {
    configurations.configureEach {
        resolutionStrategy.force('${GUAVA_PIN}')
    }
}
`;

/** Appends the block to an app/build.gradle once. */
export function addPackaging(gradle: string): string {
  return gradle.includes(PACKAGING_MARKER) ? gradle : `${gradle.replace(/\s*$/, '\n')}${PACKAGING_BLOCK}`;
}

export const withPdfiumPackaging: ConfigPlugin = (config) =>
  withAppBuildGradle(config, (c) => { c.modResults.contents = addPackaging(c.modResults.contents); return c; });
export default withPdfiumPackaging;
