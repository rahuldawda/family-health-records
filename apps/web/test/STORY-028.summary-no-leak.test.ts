// STORY-028 / S5-B8 privacy (web, source scan): the summary keeps nothing about a person, draws no HTML from data, reads values by the one path and logs nothing. Plan: docs/testing/s5/S5-B8.md (SC-18).
// Scans every source file under apps/web/src/summary/** (not the tests). Fails when the folder does not exist yet: the screens are not built. Also holds the Home seam: HomeScreen.tsx is a shared file and keeps
// one bare <SummarySlot /> (no props, no import from the summary folder), so the slot reads its person and data from a provider.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = fileURLToPath(new URL('../src/summary', import.meta.url));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : []));
const files = (() => { try { return walk(dir); } catch { return []; } })();
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/.*$/gm, '$1');
const offenders = (re: RegExp) => { expect(files.length, 'there are sources to scan (an empty folder passes every rule, so it fails here)').toBeGreaterThan(0); return files.filter((f) => re.test(code(f))).map((f) => f.slice(dir.length)); };

describe('STORY-028 S5-B8 the summary source (web)', () => {
  it('STORY-028 the folder exists and holds SummaryRegion', () => {
    expect(files.map((f) => f.slice(dir.length + 1))).toContain('SummaryRegion.tsx');
  });
  it('STORY-028 no storage of any kind: no localStorage, sessionStorage, indexedDB, caches, cookies, no service worker', () => {
    expect(offenders(/\b(localStorage|sessionStorage|indexedDB|caches\.|document\.cookie|serviceWorker|openDatabase|StorageManager)\b/)).toEqual([]);
  });
  it('STORY-028 no HTML from data: no dangerouslySetInnerHTML, innerHTML, outerHTML, insertAdjacentHTML, document.write, eval or new Function', () => {
    expect(offenders(/dangerouslySetInnerHTML|\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write|\beval\s*\(|new Function\s*\(/)).toEqual([]);
  });
  it('STORY-028 no network of its own: no fetch, XMLHttpRequest, EventSource, WebSocket or sendBeacon (the read goes through core\'s summary API)', () => {
    expect(offenders(/\bfetch\s*\(|XMLHttpRequest|EventSource|WebSocket|sendBeacon/)).toEqual([]);
  });
  it('STORY-028 no direct table read: nothing names rest/v1/lab_values, rest/v1/documents or .from(lab_values)', () => {
    expect(offenders(/rest\/v1\/(lab_values|documents)|\.from\(\s*['"`](lab_values|documents)['"`]/)).toEqual([]);
  });
  it('STORY-028 nothing is logged: no console call, no debugger, no alert', () => {
    expect(offenders(/\bconsole\s*\.|\bdebugger\b|\balert\s*\(/)).toEqual([]);
  });
  it('STORY-028 no third party analytics, crash or chart library; no javascript: address', () => {
    expect(offenders(/from\s+['"](chart\.js|d3[^'"]*|recharts|echarts|plotly[^'"]*|highcharts|@sentry[^'"]*|posthog[^'"]*|mixpanel[^'"]*|amplitude[^'"]*)['"]/)).toEqual([]);
    expect(offenders(/javascript:/i)).toEqual([]);
  });
  it('STORY-028 no hard-coded English: a rendered sentence comes from the catalogue (the lint rule reads the same; this catches a literal word of the contract in a screen)', () => {
    expect(offenders(/>\s*(Out of range|Latest results|First result|None out of range|No High or Low in the latest results\.|Loading results|Needs a connection|No reports yet|Check them)\s*</)).toEqual([]);
    expect(offenders(/['"`](Out of range|Latest results|First result|None out of range|No High or Low in the latest results\.|Loading results\.\.\.|Needs a connection|No reports yet)['"`]/)).toEqual([]);
  });
});

describe('STORY-028 the Home seam (web)', () => {
  const home = readFileSync(fileURLToPath(new URL('../src/HomeScreen.tsx', import.meta.url)), 'utf8');
  it('STORY-028 HomeScreen.tsx draws the slot bare, once, and imports nothing from the summary folder (the shared file is not edited for the summary)', () => {
    expect(home.match(/<SummarySlot\s*\/>/g)).toHaveLength(1);
    expect(home).not.toMatch(/from\s+['"]\.\/summary\//);
    expect(home).toContain("from './home/SummarySlot.tsx'");
  });
});
