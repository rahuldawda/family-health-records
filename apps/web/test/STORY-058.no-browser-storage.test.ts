// STORY-058 (S5-B4, web unit; plan PC-13, security plan note 2.4 and 2.6): the person choice lives in the account, so nothing under apps/web/src/person/** may write
// to browser storage, cookies, the address or the title, or log anything. A source scan, as the no-console scan of the core does.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = resolve(import.meta.dirname, '../src/person');
const files = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)])) : []);
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('STORY-058 the person choice is kept in the account, not in the browser', () => {
  it('STORY-058 the person folder exists and holds source files (so the scan cannot pass by finding nothing)', () => {
    expect(files(dir).filter((f) => /\.(ts|tsx)$/.test(f)).length).toBeGreaterThan(0);
  });
  it.each([
    ['localStorage', /\blocalStorage\b/],
    ['sessionStorage', /\bsessionStorage\b/],
    ['indexedDB', /\bindexedDB\b/],
    ['the Cache API', /\bcaches\s*\.|\bCacheStorage\b/],
    ['a cookie', /document\s*\.\s*cookie/],
    ['the history state', /history\s*\.\s*(pushState|replaceState)/],
    ['the address (location)', /location\s*\.\s*(hash|search|href|assign|replace)\s*=|location\s*\.\s*(assign|replace)\s*\(/],
    ['the document title', /document\s*\.\s*title\s*=/],
    ['the console', /\bconsole\s*\./],
  ])('STORY-058 no file under apps/web/src/person writes to %s', (_name, re) => {
    const hits = files(dir).filter((f) => /\.(ts|tsx)$/.test(f)).filter((f) => re.test(strip(readFileSync(f, 'utf8')))).map((f) => f.slice(dir.length + 1));
    expect(hits).toEqual([]);
  });
  it('STORY-058 no file under apps/web/src/person puts a person in a URL query, hash or path', () => {
    const hits = files(dir).filter((f) => /\.(ts|tsx)$/.test(f)).filter((f) => /[?&#]person=|[?&#]profile=|\/person\/\$\{|\/profile\/\$\{/.test(strip(readFileSync(f, 'utf8')))).map((f) => f.slice(dir.length + 1));
    expect(hits).toEqual([]);
  });
});
