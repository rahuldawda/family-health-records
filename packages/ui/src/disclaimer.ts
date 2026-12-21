// STORY-090 AC1, AC3, AC5 and NAVIGATION 11.3: the rules of the disclaimer footer, shared by the web and Android. @fhr/ui has no React, so this is the spec only: each app
// draws its own footer from it (apps/web/src/DisclaimerFooter.tsx, apps/mobile/src/DisclaimerFooter.tsx). The wording is the compliance-reviewer's, in the catalogue.
import { space, type, typeCalm, typeDoctor } from './tokens.ts';

/** The catalogue key of the footer text (packages/i18n/locales/en/disclaimer.json). */
export const DISCLAIMER_KEY = 'disclaimer.footer';

const STYLE = { standard: type.bodySmall, calm: typeCalm.bodySmall, doctor: typeDoctor.label } as const;

/** The last element of the scrolling content: wraps and scales with the system font, never pinned, clipped or capped. */
export function disclaimerFooterSpec(mode: 'standard' | 'calm' | 'doctor') {
  return {
    key: DISCLAIMER_KEY,
    textStyle: STYLE[mode],
    colorRole: 'onSurfaceVariant',
    spaceAbove: space[5],
    spaceBelow: space[7],
    align: 'left',
    fullWidth: true,
    wraps: true,
    maxLines: null,
    headingLevel: null,
    pinned: false,
    scalesWithFont: true,
    maxFontMultiplier: null,
    fixedHeight: false,
  } as const;
}
