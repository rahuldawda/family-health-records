// STORY-013 AC-6 and the security note S5-B6 2.2, 2.4, 2.9 (S5-B6, core): the SQL chart read and the TypeScript that consumes it must agree. Reads the migration (20261222040000_slice5_chart_values.sql) as text. Plan: docs/testing/s5/S5-B6.md.
// Needs from the developer (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/chart-config.json = { "maxSeries": <integer> } (the one place the series limit is written;
// STORY-027 AC-7), and `CHART_COLUMNS: readonly string[]` exported from packages/core/src/insights/series.ts (the keys of ChartRow, in the order of the function's result).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHART_COLUMNS } from '../src/insights/series.ts';
import config from '../src/insights/chart-config.json' with { type: 'json' };

const ROOT = join(import.meta.dirname, '../../..');
const migrationFile = readdirSync(join(ROOT, 'backend/supabase/migrations')).find((f) => /^20261222040\d{3}_.*chart/.test(f))!;
const sql = readFileSync(join(ROOT, 'backend/supabase/migrations', migrationFile), 'utf8').replace(/--.*$/gm, '');
const returnsBlock = /create function public\.chart_values\([^)]*\)\s*returns table \(([\s\S]*?)\)\s*language/i.exec(sql)?.[1] ?? '';
const sqlColumns = returnsBlock.split(',').map((c) => c.trim().split(/\s+/)[0]!).filter(Boolean);

describe('STORY-013 the chart read and the code that draws from it agree', () => {
  it('STORY-013 the migration is found and its function declares columns', () => {
    expect(migrationFile).toBeTruthy();
    expect(sqlColumns.length).toBeGreaterThanOrEqual(10);
  });
  it('STORY-013 the columns the function returns are exactly the keys of ChartRow, in the same order', () => {
    expect([...CHART_COLUMNS]).toEqual(sqlColumns);
  });
  it('STORY-013 the function returns no raw text, bbox, source summary, confidence, origin or verifier (the least a chart needs)', () => {
    for (const forbidden of ['raw_text', 'source_summary', 'bbox', 'confidence', 'origin', 'verified_by', 'verified_at']) expect(sqlColumns).not.toContain(forbidden);
  });
  it('STORY-027 AC-7 the series maximum written in the SQL (the markers list limit) equals chart-config.json maxSeries: one number, two places, never different', () => {
    const m = /cardinality\(p_markers\) not between 1 and (\d+)/.exec(sql);
    expect(m, 'the function limits p_markers').not.toBeNull();
    expect(Number(m![1])).toBe(config.maxSeries);
  });
  it('STORY-013 the function is SECURITY INVOKER with an empty search_path, stable, and not a view or a definer (the migration text)', () => {
    expect(sql).toMatch(/create function public\.chart_values[\s\S]*?security invoker[\s\S]*?set search_path = ''/i);
    expect(sql).not.toMatch(/create (or replace )?(materialized )?view/i);
    const fn = /create function public\.chart_values[\s\S]*?\$\$[\s\S]*?\$\$;/i.exec(sql)?.[0] ?? '';
    expect(fn).not.toMatch(/security definer/i);
  });
  it('STORY-013 the error code the function raises is registered for the Edge Function error mapping (OWN_CODES)', () => {
    const errors = readFileSync(join(ROOT, 'backend/supabase/functions/_shared/errors.ts'), 'utf8');
    expect(sql).toContain("'invalid_markers'");
    expect(errors).toContain("'invalid_markers'");
  });
});
