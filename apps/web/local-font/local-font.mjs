// Local Playwright runs use CI's system font (docs/CI.md, "Local font"). CI's runner resolves system-ui to DejaVu Sans; a developer machine may pick
// another font with other widths (Inter in the cloud sandbox), and width faults then show only in CI. Linux only: fontconfig is not how macOS or
// Windows choose fonts, and CI is left as it is.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

export const FONTS_CONF = resolve(import.meta.dirname, 'fonts.conf');
export const NO_DEJAVU = 'local font: DejaVu Sans is not installed (or fc-list is missing), so text widths may differ from CI (docs/CI.md, "Local font")';

const listFonts = () => execFileSync('fc-list', [':', 'family'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 });

/** Sets FONTCONFIG_FILE in `env` for the browsers Playwright starts. A value already set, CI, or another OS: nothing changes. */
export function applyCiFont(env = process.env, { platform = process.platform, list = listFonts, warn = (m) => process.stderr.write(`${m}\n`) } = {}) {
  if (platform !== 'linux' || env.CI || env.FONTCONFIG_FILE || env.FHR_LOCAL_FONT === 'missing') return;
  let installed = false;
  try {
    installed = list().split('\n').some((line) => line.split(',').some((name) => name.trim() === 'DejaVu Sans'));
  } catch {
    // no fc-list: the same as not installed
  }
  if (installed) {
    env.FONTCONFIG_FILE = FONTS_CONF;
    return;
  }
  env.FHR_LOCAL_FONT = 'missing'; // Playwright loads its config again in every worker: warn once
  warn(NO_DEJAVU);
}
