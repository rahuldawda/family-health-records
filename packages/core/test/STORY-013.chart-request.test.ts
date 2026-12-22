// STORY-013 / security note S5-B6 2.2 (S5-B6, core): the chart read is a POST to an RPC, so the profile id and the marker codes never sit in a URL (URLs end up in proxy and API logs; marker codes are health data). Plan: docs/testing/s5/S5-B6.md.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/chart-request.ts
//   chartValuesRequest(profileId: string, markers: string[] | null): { method: 'POST'; path: string; body: { p_profile: string; p_markers: string[] | null } }
//   MAX_MARKERS_PER_READ = the series maximum (chart-config.json); more entries throws a plain Error with the message "invalid_markers" (never the markers)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS_PER_READ, chartValuesRequest } from '../src/insights/chart-request.ts';
import config from '../src/insights/chart-config.json' with { type: 'json' };

const P = '3f2c9e1a-7b64-4d8e-9a10-5c2e8d4f6b71';
describe('STORY-013 the chart read is a POST with the ids in the body', () => {
  it('STORY-013 the request is a POST to rest/v1/rpc/chart_values', () => {
    const r = chartValuesRequest(P, ['CHOL_TOTAL', 'HDL_C']);
    expect(r.method).toBe('POST');
    expect(r.path).toBe('rest/v1/rpc/chart_values');
  });
  it('STORY-013 the path has no query string and holds neither the profile id nor a marker code (they are in the body)', () => {
    const r = chartValuesRequest(P, ['CHOL_TOTAL', 'HDL_C']);
    expect(r.path).not.toMatch(/[?&=#]/);
    expect(r.path).not.toContain(P);
    expect(r.path).not.toMatch(/CHOL|HDL/);
    expect(r.body).toEqual({ p_profile: P, p_markers: ['CHOL_TOTAL', 'HDL_C'] });
  });
  it('STORY-013 no marker list means every marker: p_markers is null, not an empty list (the function refuses an empty list)', () => {
    expect(chartValuesRequest(P, null).body.p_markers).toBeNull();
  });
  it('STORY-013 more markers than the series maximum is refused before any request, and the message holds no marker', () => {
    const many = Array.from({ length: MAX_MARKERS_PER_READ + 1 }, (_, i) => `CANARY-${i}`);
    expect(() => chartValuesRequest(P, many)).toThrow('invalid_markers');
    try { chartValuesRequest(P, many); } catch (e) { expect(String((e as Error).message)).not.toContain('CANARY'); }
  });
  it('STORY-013 the limit is the configured series maximum', () => {
    expect(MAX_MARKERS_PER_READ).toBe(config.maxSeries);
  });
  it('STORY-013 an empty list is refused (the function would raise), not sent', () => {
    expect(() => chartValuesRequest(P, [])).toThrow('invalid_markers');
  });
});

describe('STORY-013 nothing in the insights code reads the chart with a GET', () => {
  const dir = join(import.meta.dirname, '../src/insights');
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
  it('STORY-013 no file under packages/core/src/insights builds a rest/v1 URL with a query for lab_values or chart_values', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      expect(src, f).not.toMatch(/rest\/v1\/(lab_values|chart_values)\?/);
      expect(src, f).not.toMatch(/marker_code=(eq|in)\./);
    }
  });
});
