// Reading server-rendered screens (qa-lead, slice 3). The screen tests render with react-dom/server; these helpers find elements by test id and
// read their text, so a test says what is on the screen, not which regular expression matched. Handles React's output only (well formed,
// void elements, comments, the entities React writes). Identical copy in apps/mobile/test/helpers/html.ts.
export interface El { tag: string; attrs: Record<string, string>; children: Array<El | string> }

const VOID = new Set(['input', 'img', 'br', 'hr', 'meta', 'link']);
const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'", '&nbsp;': ' ' };
export const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|nbsp|#x27|#39);/g, (m) => ENT[m] ?? m);

function attrsOf(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/([^\s=/>"']+)(?:="([^"]*)")?/g)) out[m[1]!.toLowerCase()] = decode(m[2] ?? '');
  return out;
}

export function parse(html: string): El {
  const root: El = { tag: '#root', attrs: {}, children: [] };
  const stack: El[] = [root];
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)>|<([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g)) {
    const top = stack[stack.length - 1]!;
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    if (m[2]) {
      const el: El = { tag: m[2].toLowerCase(), attrs: attrsOf((m[3] ?? '').replace(/\/$/, '')), children: [] };
      top.children.push(el);
      if (!VOID.has(el.tag) && !m[3]!.endsWith('/')) stack.push(el);
      continue;
    }
    if (m[4] !== undefined) top.children.push(decode(m[4]));
  }
  return root;
}

export function walk(el: El, f: (e: El) => void): void {
  for (const c of el.children) if (typeof c !== 'string') { f(c); walk(c, f); }
}
export const all = (html: string | El, pred: (e: El) => boolean): El[] => {
  const out: El[] = [];
  walk(typeof html === 'string' ? parse(html) : html, (e) => { if (pred(e)) out.push(e); });
  return out;
};
export const byId = (html: string, id: string): El | null => all(html, (e) => e.attrs['data-testid'] === id)[0] ?? null;
export const allById = (html: string, id: string): El[] => all(html, (e) => e.attrs['data-testid'] === id);
export const idsOf = (html: string): string[] => all(html, (e) => 'data-testid' in e.attrs).map((e) => e.attrs['data-testid']!);
/** Visible text of an element: its text nodes joined, whitespace collapsed. */
export const text = (e: El | null): string => {
  if (!e) return '';
  const parts: string[] = [];
  const rec = (n: El | string) => { if (typeof n === 'string') parts.push(n); else n.children.forEach(rec); };
  rec(e);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
};
/** The text of the whole page. */
export const pageText = (html: string): string => text(parse(html));
export const isDisabled = (e: El | null): boolean => !!e && (e.attrs['aria-disabled'] === 'true' || 'disabled' in e.attrs);
