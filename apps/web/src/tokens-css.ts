import { control, focus, focusInCalm, fontFamily, gap, gapInCalm, googleButton, layout, maxLineLengthRem, motion, radius, radiusInCalm, size, sizeInCalm, space, stroke, type, typeCalm, typeDoctor, typeInCalm, typeLook, type TypeStyle } from '@fhr/ui';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Publishes the type, size and space tokens as CSS custom properties (tokens.md: space.4 -> --space-4). Colours are not set here: colours.css holds them,
 * so the saved palette and mode are right before this script runs.
 * Uses the CSSOM, which a strict `style-src 'self'` CSP allows (an inline style attribute or element would not).
 */
export function applyTokens(root: HTMLElement): void {
  const set = (name: string, value: string) => root.style.setProperty(name, value);
  const style = (name: string, v: TypeStyle) => {
    set(`--${name}-size`, `${v.size / 16}rem`);
    set(`--${name}-line`, `${v.lineHeight / 16}rem`);
    set(`--${name}-weight`, String(v.weight));
    if (v.family) set(`--${name}-family`, `var(--font-${v.family})`);
  };
  set('--font-text', fontFamily.web.text);
  set('--font-display', fontFamily.web.display);
  for (const [k, v] of Object.entries(type)) style(`type-${kebab(k)}`, v);
  // the look's own names (STORY-132): --look-quiet-size, --look-title-phone-size ...
  for (const [k, v] of Object.entries(typeLook)) style(`look-${kebab(k)}`, v);
  for (const [k, v] of Object.entries(typeCalm)) style(`type-calm-${kebab(k)}`, v);
  for (const [k, v] of Object.entries(typeDoctor)) style(`type-doctor-${kebab(k)}`, v);
  // STORY-129: what a person in Calm keeps where Calm has no size of its own; styles.css puts these in place of the Standard ones when the look is Calm
  for (const [k, v] of Object.entries(typeInCalm)) style(`type-in-calm-${kebab(k)}`, v);
  set('--size-in-calm-target-main', `${sizeInCalm.targetMain}px`);
  set('--size-in-calm-row', `${sizeInCalm.row}px`);
  for (const [k, v] of Object.entries(gapInCalm)) set(`--gap-in-calm-${k}`, `${v}px`);
  set('--size-target', `${size.target}px`);
  set('--size-target-calm', `${size.targetCalm}px`);
  set('--size-target-main', `${size.targetMain}px`);
  set('--size-row', `${size.row}px`);
  set('--size-tab', `${size.tab}px`);
  for (const [k, v] of Object.entries(gap)) set(`--gap-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(space)) set(`--space-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radius)) set(`--radius-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radiusInCalm)) set(`--radius-in-calm-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(control)) set(`--control-${kebab(k)}`, `${v}px`);
  for (const [k, v] of Object.entries(layout)) set(`--layout-${kebab(k)}`, `${v}px`);
  for (const [k, v] of Object.entries(motion)) set(`--motion-${k}`, `${v.ms}ms ${v.curve}`);
  // Google's own button, the same in every theme
  for (const [name, k] of [['fill', 'fill'], ['edge', 'line'], ['words', 'words']] as const) set(`--google-${name}`, googleButton[k]);
  style('google', { ...googleButton, weight: 500 });
  set('--stroke-hairline', `${stroke.hairline}px`);
  set('--focus-width', `${focus.width}px`);
  set('--focus-in-calm-width', `${focusInCalm.width}px`);
  set('--focus-offset', `${focus.offset}px`);
  set('--max-line-length', `${maxLineLengthRem}rem`);
}
