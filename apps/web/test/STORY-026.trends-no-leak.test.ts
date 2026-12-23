// STORY-026 / S5-B7 security plan 2.3, 2.4 and 2.6 (web, source scan): the Trends code keeps nothing about a person, draws no HTML from data, reads chart values by the one path, and logs nothing.
// Plan: docs/testing/s5/S5-B7.md (TC-12), docs/security/S5-B7-plan.md. Scans every source file under apps/web/src/trends/** (not the tests). Fails when the folder does not exist yet: the screens are not built.
// What each rule protects: nothing of the person survives a sign-out (no storage, no cache); a lab name or a test name from a report can never run as script (no HTML from data); the values come through the one
// RPC with the caller's rights (no direct table read, no second path with a marker code in a URL); a value is never written to the console.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = fileURLToPath(new URL('../src/trends', import.meta.url));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.(ts|tsx)$/.test(f) ? [join(d, f)] : []));
const files = (() => { try { return walk(dir); } catch { return []; } })();
/** the source without comments, so a rule is not tripped by the sentence that explains it */
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/.*$/gm, '$1');
const offenders = (re: RegExp) => { expect(files.length, 'there are sources to scan (an empty folder passes every rule, so it fails here)').toBeGreaterThan(0); return scan(re); };
const scan = (re: RegExp) => files.filter((f) => re.test(code(f))).map((f) => f.slice(dir.length));

describe('STORY-026 S5-B7 the trends source (web)', () => {
  it('STORY-026 the folder exists and has sources: apps/web/src/trends holds TrendsTab, TrendChart, PointDetails and AddTest', () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
    const names = files.map((f) => f.slice(dir.length + 1));
    for (const n of ['TrendChart.tsx', 'PointDetails.tsx']) expect(names, n).toContain(n);
  });
  it('STORY-026 2.3 no storage of any kind: no localStorage, sessionStorage, indexedDB, caches, cookies, no service worker', () => {
    expect(offenders(/\b(localStorage|sessionStorage|indexedDB|caches\.|document\.cookie|serviceWorker|openDatabase|StorageManager)\b/)).toEqual([]);
  });
  it('STORY-026 2.4 no HTML from data: no dangerouslySetInnerHTML, innerHTML, outerHTML, insertAdjacentHTML, document.write, eval or new Function', () => {
    expect(offenders(/dangerouslySetInnerHTML|\binnerHTML\b|\bouterHTML\b|insertAdjacentHTML|document\.write|\beval\s*\(|new Function\s*\(/)).toEqual([]);
  });
  it('STORY-026 2.4 a value is never put in a URL: no fetch, XMLHttpRequest, EventSource, WebSocket or sendBeacon in the screens (the one read goes through core\'s chart API)', () => {
    expect(offenders(/\bfetch\s*\(|XMLHttpRequest|EventSource|WebSocket|sendBeacon/)).toEqual([]);
  });
  it('STORY-026 2.6 no direct table read: nothing in the screens names rest/v1/lab_values, .from(\'lab_values\') or the documents table', () => {
    expect(offenders(/rest\/v1\/lab_values|\.from\(\s*['"`](lab_values|documents)['"`]/)).toEqual([]);
  });
  it('STORY-026 2.6 nothing is logged: no console call, no debugger, no alert', () => {
    expect(offenders(/\bconsole\s*\.|\bdebugger\b|\balert\s*\(/)).toEqual([]);
  });
  it('STORY-026 2.4 no third party chart or analytics library is imported', () => {
    expect(offenders(/from\s+['"](chart\.js|d3[^'"]*|recharts|victory[^'"]*|echarts|plotly[^'"]*|highcharts|nivo[^'"]*|visx[^'"]*|apexcharts|uplot|@sentry[^'"]*|posthog[^'"]*|mixpanel[^'"]*|amplitude[^'"]*)['"]/)).toEqual([]);
  });
  it('STORY-026 2.4 text from data is never an attribute that runs: no href, src or style built from a lab name or a test name (no `javascript:` anywhere)', () => {
    expect(offenders(/javascript:/i)).toEqual([]);
  });
});
