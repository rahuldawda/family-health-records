// STORY-014 AC-1, STORY-096 AC-3 and SEC-A11-02, 04, 10 (S5-A11, web unit, source scans): the review code keeps nothing in the browser, opens nothing, makes no Blob address, writes no health text into the address, the title or an error. Plan: docs/testing/s5/S5-A11.md ("source scans"); security: docs/security/S5-A11-plan.md sections 2.3, 3, 6.
// Reads the source of apps/web/src/review/**. A hostile raw text is shown as text because nothing here builds markup from strings.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = resolve(import.meta.dirname, '../src');
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const files = () => walk(join(src, 'review')).filter((f) => /\.(ts|tsx)$/.test(f));
const code = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

describe('STORY-096 AC-3 the review code keeps nothing and logs nothing (web)', () => {
  it('STORY-096 AC-3 apps/web/src/review/** has no console, no browser storage, no cache, no service worker, no cookie', () => {
    expect(files().length).toBeGreaterThan(8);
    for (const f of files()) {
      const c = code(f);
      expect(c, `${f}: console`).not.toMatch(/\bconsole\./);
      expect(c, `${f}: storage`).not.toMatch(/\b(localStorage|sessionStorage|indexedDB|caches\.|serviceWorker|document\.cookie|openDatabase|StorageManager)\b/);
    }
  });
  it('SEC-A11-02 no markup is built from a string and no Blob address is made: no dangerouslySetInnerHTML, innerHTML, outerHTML, insertAdjacentHTML, document.write, createObjectURL, eval or Function constructor', () => {
    for (const f of files()) {
      const c = code(f);
      expect(c, f).not.toMatch(/\b(dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|createObjectURL|revokeObjectURL|new Function|eval\()/);
    }
  });
  it('SEC-A11-02 the review opens no window, link or beacon of its own: no window.open, no target=_blank, no sendBeacon, no Image beacon, no WebSocket or EventSource, no analytics', () => {
    for (const f of files()) {
      const c = code(f);
      expect(c, f).not.toMatch(/\b(window\.open|sendBeacon|new Image\(|WebSocket|EventSource|XMLHttpRequest|navigator\.share)\b|target="_blank"/);
      expect(c, `${f}: analytics`).not.toMatch(/\b(analytics|gtag|sentry|amplitude|mixpanel|posthog|crashlytics|bugsnag)\b/i);
    }
  });
  it('SEC-A11-02 history and the title carry no health text: no pushState or replaceState with a state object, no document.title set from a variable', () => {
    for (const f of files()) {
      const c = code(f);
      for (const m of c.matchAll(/history\.(pushState|replaceState)\(([^,)]*)/g)) expect(m[2]!.trim(), `${f}: ${m[0]}`).toBe('null');
      for (const m of c.matchAll(/document\.title\s*=\s*([^;\n]+)/g)) expect(m[1], `${f}: ${m[0]}`).toMatch(/^\s*['"`][^`$]*['"`]\s*$|t\('review\.[a-zA-Z.]+'\)/);
    }
  });
  it('STORY-096 AC-3 no throw, error or log call carries a template, a concatenation or data: only fixed words and closed kinds', () => {
    for (const f of files()) {
      const c = code(f);
      for (const m of c.matchAll(/\bthrow\s+new\s+\w*Error\(([^)]*)\)/g)) expect(m[1], `${f}: ${m[0]}`).not.toMatch(/`|\+|message|rawText|valueOriginal|\.value\b|markerCode|personName|\bname\b|\bid\b|\.text\b/);
      for (const m of c.matchAll(/\blog\(([^)]*)\)/g)) expect(m[1], `${f}: ${m[0]}`).toMatch(/^\s*['"][a-z_.]+['"]\s*$/);
    }
  });
  it('SEC-A11-02 the picture is drawn into canvases and handed on as a data:image string: toDataURL is used and no Blob is', () => {
    const p = readFileSync(join(src, 'review/pictures.ts'), 'utf8');
    expect(p).toMatch(/toDataURL\('image\/png'\)/); expect(p).not.toMatch(/\btoBlob\b|createObjectURL/);
  });
  it('SEC-A11-02 the download is asked for with no-store and no credentials, once per report: one sign call in the module, and the file is kept by report id', () => {
    const p = readFileSync(join(src, 'review/pictures.ts'), 'utf8');
    expect(p).toMatch(/cache:\s*'no-store'/); expect(p).toMatch(/credentials:\s*'omit'/); expect(p).toMatch(/referrerPolicy:\s*'no-referrer'/);
    expect(p).toMatch(/files\.get\(documentId\)/); expect(p).toMatch(/files\.set\(documentId/);
    expect((p.match(/api\.sign\(/g) ?? []).length).toBe(1);
  });
  it('SEC-A11-02 the pictures are dropped when the review is left (dispose on unmount)', () => {
    const host = readFileSync(join(src, 'review/ReviewHost.tsx'), 'utf8');
    expect(host).toMatch(/pictures\.dispose\(\)/);
    expect(readFileSync(join(src, 'review/pictures.ts'), 'utf8')).toMatch(/dispose\(\): void/);
  });
});

describe('SEC-A11-12 the typed fields offer no autofill the numbers (web)', () => {
  it('SEC-A11-12 every text input of the review code has autoComplete="off"', () => {
    for (const f of files()) {
      const c = code(f);
      const inputs = (c.match(/<input\b/g) ?? []).length;
      if (inputs === 0) continue;
      expect((c.match(/autoComplete="off"/g) ?? []).length, f).toBeGreaterThanOrEqual(inputs);
    }
  });
});
