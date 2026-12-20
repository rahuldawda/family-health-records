// Android config plugin (every build): makes the PINNED libpdfium.so the one that ships (ADR-010 D3.1). The binding's AAR carries its own libpdfium.so for every ABI; the app keeps the first libpdfium.so
// the merge finds (this module's pinned one comes before the dependencies'), leaves it unstripped so its bytes stay the locked ones, and ships no x86 library at all (x86 is not a shipped ABI).
// UNVERIFIED reading of the merge order: scripts/ci/check-apk-pdfium.mjs proves on every CI run that the built APK holds the locked library on each ABI and no copy of the AAR's.
import { withAppBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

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
`;

/** Appends the block to an app/build.gradle once. */
export function addPackaging(gradle: string): string {
  return gradle.includes(PACKAGING_MARKER) ? gradle : `${gradle.replace(/\s*$/, '\n')}${PACKAGING_BLOCK}`;
}

export const withPdfiumPackaging: ConfigPlugin = (config) =>
  withAppBuildGradle(config, (c) => { c.modResults.contents = addPackaging(c.modResults.contents); return c; });
export default withPdfiumPackaging;
