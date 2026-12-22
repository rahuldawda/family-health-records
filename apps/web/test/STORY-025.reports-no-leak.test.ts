// STORY-025 / STORY-057 / STORY-071 (S5-B9, privacy, web): a source scan of apps/web/src/reports/**. No storage API, no markup injection, no console, no health text in a URL.
// Plan: docs/testing/s5/S5-B9.md (RC-19). The directory must exist and hold the screens, so the scan cannot pass on nothing.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(import.meta.dirname, '../src/reports');
const files = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : [])) : []);
const src = () => files(DIR).map((f) => ({ f, s: readFileSync(f, 'utf8') }));
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('STORY-025 AC-5 the reports source holds nothing that leaks', () => {
  it('STORY-025 AC-5 apps/web/src/reports exists with the list and the report screen', () => {
    const names = files(DIR).map((f) => f.split('/').pop());
    expect(names).toEqual(expect.arrayContaining(['ReportsTab.tsx', 'ReportScreen.tsx']));
  });
  it('STORY-025 AC-5 no browser storage: no localStorage, sessionStorage, indexedDB, caches, document.cookie', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b|\bcaches\./);
  });
  it('STORY-025 AC-5 no markup injection: no dangerouslySetInnerHTML, innerHTML, outerHTML, insertAdjacentHTML', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML|\.outerHTML|insertAdjacentHTML/);
  });
  it('STORY-025 AC-5 no console and no debugger', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/\bconsole\.|\bdebugger\b/);
  });
  it('STORY-025 AC-5 no health text in a read URL: no ilike, no lab or doctor in a query string', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/ilike|[?&](lab|doctor|lab_or_hospital)=/);
  });
  it('STORY-057 AC-6 every document read that lists reports selects uploaded_by and profile_id (without them "Added by" cannot be shown)', () => {
    const reads = src().flatMap(({ f, s }) => [...code(s).matchAll(/select=([^'"`&]+)/g)].map((m) => ({ f, sel: m[1]! })));
    expect(reads.length).toBeGreaterThan(0);
    for (const { f, sel } of reads.filter((r) => /doc_date|doc_type/.test(r.sel))) { expect(sel, f).toContain('uploaded_by'); expect(sel, f).toContain('profile_id'); }
  });
  it('STORY-071 AC-3 no hash, object key or value field is read for a report row or the list', () => {
    for (const { f, s } of src()) expect(code(s), f).not.toMatch(/\b(sha256|source_sha256|object_key|raw_text|value_original)\b/);
  });
});
