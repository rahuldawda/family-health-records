// STORY-102 AC2, AC11, AC12 (docs/design/web/appearance.md section 8): the classic script that applies the saved choice before first paint.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FILE = join(import.meta.dirname, '../public/appearance-boot.js');
function boot(stored: string | null | Error) {
  expect(existsSync(FILE), 'apps/web/public/appearance-boot.js').toBe(true);
  const attrs: Record<string, string> = {};
  const meta = { content: 'light dark' };
  const read: string[] = [];
  const storage = { getItem: (k: string) => { read.push(k); if (stored instanceof Error) throw stored; return k === 'fhr.appearance' ? stored : null; } };
  const document = {
    documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } },
    querySelector: (s: string) => (s === 'meta[name="color-scheme"]' ? { setAttribute: (_: string, v: string) => { meta.content = v; } } : null),
  };
  // the script is run with only these two names; reading anything else throws and fails the test
  new Function('localStorage', 'document', 'location', 'window', readFileSync(FILE, 'utf8'))(storage, document, undefined, undefined);
  return { attrs, meta: meta.content, read };
}

describe('STORY-102 appearance boot script', () => {
  it.each(['green', 'wine', 'blue', 'graphite'].flatMap((p) => ['system', 'light', 'dark'].map((m) => [p, m] as const)))('STORY-102 AC11 %s / %s is applied to <html>', (palette, mode) => {
    const r = boot(JSON.stringify({ palette, mode }));
    expect(r.attrs).toEqual(mode === 'system' ? { 'data-palette': palette } : { 'data-palette': palette, 'data-mode': mode });
    expect(r.meta).toBe(mode === 'system' ? 'light dark' : mode);
    expect(r.read).toEqual(['fhr.appearance']);
  });
  it.each<[string, string | null | Error]>([['nothing stored', null], ['not JSON', 'x{'], ['null', 'null'], ['unknown values', '{"palette":"pink","mode":"dim"}'], ['a colour of before, cool', '{"palette":"cool","mode":"system"}'], ['a colour of before, warm', '{"palette":"warm","mode":"system"}'], ['storage throws', new Error('blocked')]])(
    'STORY-102 AC2 AC12 %s: the defaults, and no error', (_n, stored) => {
      const r = boot(stored);
      expect(r.attrs).toEqual({ 'data-palette': 'green' });
      expect(r.meta).toBe('light dark');
    });
  it('STORY-102 AC12 index.html loads it in <head>, classic and blocking, before the app script', () => {
    const html = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('<script src="/appearance-boot.js"></script>');
    expect(html.indexOf('/appearance-boot.js')).toBeLessThan(html.indexOf('type="module"'));
    // no inline script anywhere: the CSP is script-src 'self'
    expect(html.match(/<script(?![^>]*\bsrc=)[^>]*>/g)).toBeNull();
  });
});
