// Layout C (STORY-103 to STORY-107): reads the app's own stylesheets as rules, so a test can say which declarations a selector has.
// Deliberately small: no cascade and no specificity. Computed styles are proved in the browser (e2e/web).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Rule { media: string; selectors: string[]; decls: Record<string, string> }

export function parseCss(css: string, media = ''): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const head = text.slice(i, open).replace(/^[\s\S]*;/, '').trim();
    let depth = 1;
    let j = open + 1;
    for (; j < text.length && depth > 0; j++) depth += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0;
    const body = text.slice(open + 1, j - 1);
    if (head.startsWith('@media')) rules.push(...parseCss(body, head.slice(6).trim()));
    else if (!head.startsWith('@')) {
      const decls = Object.fromEntries(body.split(';').map((d) => d.split(/:(.*)/s).map((s) => s?.trim())).filter((d) => d[0] && d[1]).map((d) => [d[0]!, d[1]!.replace(/\s+/g, ' ')]));
      rules.push({ media, selectors: head.split(/,(?![^([]*[)\]])/).map((s) => s.trim().replace(/\s+/g, ' ')), decls });
    }
    i = j;
  }
  return rules;
}

const SRC = join(import.meta.dirname, '../../src');
export const appRules = (): Rule[] => readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).sort().flatMap((f) => parseCss(readFileSync(join(SRC, f), 'utf8')));

/** The declarations of exactly this selector outside any media query, later rules winning. */
export const declsOf = (selector: string, rules = appRules(), media = ''): Record<string, string> =>
  Object.assign({}, ...rules.filter((r) => r.media === media && r.selectors.includes(selector)).map((r) => r.decls));

/** A length as CSS pixels: px, rem (16 px at the default root size) and the app's own space, radius, size and type tokens. */
export function px(value: string | undefined): string {
  const tokens: Record<string, string> = { '--space-1': '4px', '--space-2': '8px', '--space-3': '12px', '--space-4': '16px', '--space-5': '24px', '--space-6': '32px', '--radius-sm': '8px', '--radius-md': '16px', '--radius-lg': '16px', '--radius-xl': '24px', '--radius-full': '999px', '--size-target': '48px', '--size-target-main': '48px', '--size-row': '56px', '--size-target-calm': '64px' };
  return (value ?? '').replace(/var\((--[\w-]+)\)/g, (m, n: string) => tokens[n] ?? m).replace(/(-?[\d.]+)rem\b/g, (_, n: string) => `${Number(n) * 16}px`);
}
