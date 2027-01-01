import { focus, gap, gapInCalm, maxLineLengthRem, radius, size, sizeInCalm, space, type, typeCalm, typeDoctor, typeInCalm } from '@fhr/ui';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Publishes the type, size and space tokens as CSS custom properties (tokens.md: space.4 -> --space-4). Colours are not set here: colours.css holds them,
 * so the saved palette and mode are right before this script runs.
 * Uses the CSSOM, which a strict `style-src 'self'` CSP allows (an inline style attribute or element would not).
 */
export function applyTokens(root: HTMLElement): void {
  const set = (name: string, value: string) => root.style.setProperty(name, value);
  for (const [k, v] of Object.entries(type)) {
    set(`--type-${kebab(k)}-size`, `${v.size / 16}rem`);
    set(`--type-${kebab(k)}-line`, `${v.lineHeight / 16}rem`);
    set(`--type-${kebab(k)}-weight`, String(v.weight));
  }
  for (const [k, v] of Object.entries(typeCalm)) {
    set(`--type-calm-${kebab(k)}-size`, `${v.size / 16}rem`);
    set(`--type-calm-${kebab(k)}-line`, `${v.lineHeight / 16}rem`);
    set(`--type-calm-${kebab(k)}-weight`, String(v.weight));
  }
  for (const [k, v] of Object.entries(typeDoctor)) {
    set(`--type-doctor-${kebab(k)}-size`, `${v.size / 16}rem`);
    set(`--type-doctor-${kebab(k)}-line`, `${v.lineHeight / 16}rem`);
    set(`--type-doctor-${kebab(k)}-weight`, String(v.weight));
  }
  // STORY-129: what a person in Calm keeps where Calm has no size of its own; styles.css puts these in place of the Standard ones when the look is Calm
  for (const [k, v] of Object.entries(typeInCalm)) {
    set(`--type-in-calm-${kebab(k)}-size`, `${v.size / 16}rem`);
    set(`--type-in-calm-${kebab(k)}-line`, `${v.lineHeight / 16}rem`);
  }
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
  set('--focus-width', `${focus.width}px`);
  set('--focus-offset', `${focus.offset}px`);
  set('--max-line-length', `${maxLineLengthRem}rem`);
}
