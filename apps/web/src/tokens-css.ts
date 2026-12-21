import { color, focus, maxLineLengthRem, radius, size, space, type, typeCalm, typeDoctor, type ColorScheme } from '@fhr/ui';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * Publishes the design tokens as CSS custom properties (tokens.md: color.onSurface -> --color-on-surface).
 * Uses the CSSOM, which a strict `style-src 'self'` CSP allows (an inline style attribute or element would not).
 */
export function applyTokens(root: HTMLElement, scheme: 'light' | 'dark'): void {
  const set = (name: string, value: string) => root.style.setProperty(name, value);
  const roles: ColorScheme = color[scheme];
  for (const [k, v] of Object.entries(roles)) set(`--color-${kebab(k)}`, v);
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
  set('--size-target', `${size.target}px`);
  set('--size-target-calm', `${size.targetCalm}px`);
  set('--size-target-main', `${size.targetMain}px`);
  for (const [k, v] of Object.entries(space)) set(`--space-${k}`, `${v}px`);
  for (const [k, v] of Object.entries(radius)) set(`--radius-${k}`, `${v}px`);
  set('--focus-width', `${focus.width}px`);
  set('--focus-offset', `${focus.offset}px`);
  set('--max-line-length', `${maxLineLengthRem}rem`);
  root.style.colorScheme = scheme;
}
