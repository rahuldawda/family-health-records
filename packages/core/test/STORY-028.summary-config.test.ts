// STORY-028 AC-1 (S5-B8, core): the key-marker list is ONE config value read by the build (clinical decision A-Q14, team lead 22 Dec 2026: docs/clinical/S5-B8-key-markers.md).
// File under test (proposed by the qa-lead): packages/core/src/insights/summary-config.json = { "keyMarkers": string[], "caps": { "out": number, "latest": number } }, read by insights/summary.ts.
// Everything else in the S5-B8 tests reads this value; the ONE case that names the list is "config equals the clinical list" below (the qa-lead updates it, with the team lead, when the list changes).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { markerDictionary } from '../src/markers/index.ts';
import { config, numericCore } from './helpers/summary-rows.ts';

const root = resolve(import.meta.dirname, '../../..');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });

describe('STORY-028 AC-1 the key-marker list is one config value', () => {
  it('STORY-028 AC-1 config equals the clinical list: the 15 codes of docs/clinical/S5-B8-key-markers.md, in order; each exists in the dictionary as a numeric core entry', () => {
    expect(config.keyMarkers).toEqual(['HBA1C', 'GLU_FASTING', 'GLU_PP', 'CHOL_TOTAL', 'LDL_C', 'HDL_C', 'TG', 'CREAT', 'HGB', 'TSH', 'VITD_25OH', 'VITB12', 'URIC_ACID', 'ALT', 'AST']);
    for (const c of config.keyMarkers) expect(numericCore, c).toContain(c);
  });
  it('STORY-028 AC-1 the list has no duplicate, no empty entry and only strings', () => {
    expect(Array.isArray(config.keyMarkers)).toBe(true);
    expect(new Set(config.keyMarkers).size).toBe(config.keyMarkers.length);
    for (const c of config.keyMarkers) { expect(typeof c).toBe('string'); expect(c.length).toBeGreaterThan(0); }
  });
  it('STORY-028 the caps are in the same config: five out-of-range cards and six latest results before "Show all" (design limits for one screen of reading)', () => {
    expect(config.caps).toEqual({ out: 5, latest: 6 });
  });
  it('STORY-028 AC-4 "Out of range" is derived from the dictionary (every numeric core entry), not a second list: the config file has no second code list', () => {
    const raw = JSON.parse(readFileSync(join(root, 'packages/core/src/insights/summary-config.json'), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(raw).filter((k) => k !== 'note').sort()).toEqual(['caps', 'keyMarkers']);
    expect(numericCore).toHaveLength(markerDictionary.entries.filter((e) => e.tier === 'core' && (e as { value_type?: string }).value_type === 'numeric').length);
  });
  it('STORY-028 AC-1 insights/summary.ts reads the config file and holds no marker code literal', () => {
    const src = readFileSync(join(root, 'packages/core/src/insights/summary.ts'), 'utf8');
    expect(src).toContain('summary-config.json');
    const codes = markerDictionary.entries.map((e) => e.code);
    const hits = codes.filter((c) => new RegExp(`['"\`]${c}['"\`]`).test(src));
    expect(hits, 'marker codes typed in summary.ts').toEqual([]);
  });
  it('STORY-028 AC-1 neither app types a marker code or a cap in apps/*/src/summary (the UI shows what the build gives it)', () => {
    const codes = markerDictionary.entries.map((e) => e.code);
    for (const app of ['web', 'mobile']) {
      const dir = join(root, 'apps', app, 'src/summary');
      const files = walk(dir);
      expect(files.length, `${app} has summary files`).toBeGreaterThan(0);
      for (const f of files) {
        const src = readFileSync(f, 'utf8');
        const hits = codes.filter((c) => new RegExp(`['"\`]${c}['"\`]`).test(src));
        expect(hits, `${f}: marker codes typed`).toEqual([]);
        expect(/\.slice\(\s*0\s*,\s*[0-9]+\s*\)/.test(src), `${f}: a typed cap`).toBe(false);
      }
    }
  });
});
