import { compact, compactLayout, focus, maxLineLengthRem, radius, radiusCompact, size, space, type, typeCalm, typeCompact, typeDoctor } from '@fhr/ui';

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
  for (const [k, v] of Object.entries(typeCompact)) {
    set(`--type-compact-${kebab(k)}-size`, `${v.size / 16}rem`);
    set(`--type-compact-${kebab(k)}-line`, `${v.lineHeight / 16}rem`);
    set(`--type-compact-${kebab(k)}-weight`, String(v.weight));
  }
  for (const [k, v] of Object.entries(compact)) { set(`--compact-${kebab(k)}-mouse`, `${v.mouse}rem`); set(`--compact-${kebab(k)}-touch`, `${v.touch}rem`); }
  for (const [k, v] of Object.entries(compactLayout)) set(`--compact-${kebab(k)}`, `${v}rem`);
  set('--radius-compact', `${radiusCompact}px`);
  set('--size-target', `${size.target}px`);
  set('--size-target-calm', `${size.targetCalm}px`);
  set('--size-target-main', `${size.targetMain}px`);
  for (const [k, v] of Object.entries(space)) set(`--space-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radius)) set(`--radius-${k}`, `${v}px`);
  set('--focus-width', `${focus.width}px`);
  set('--focus-offset', `${focus.offset}px`);
  set('--max-line-length', `${maxLineLengthRem}rem`);
}
