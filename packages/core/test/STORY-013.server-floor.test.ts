// STORY-013 AC-6: the server's auto-accept gate repeats the digital floor in SQL (the database has no copy of thresholds.json). The two numbers must be the same number,
// or the server would hold back what the device accepts, or keep what the device would send to review. The newest migration that defines the gate is the one in force.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { shippedThresholds } from '../src/extraction/route.ts';

const migrations = resolve(import.meta.dirname, '../../../backend/supabase/migrations');
const gate = readdirSync(migrations)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(migrations, f), 'utf8').replace(/--.*$/gm, ''))
  .filter((sql) => /function\s+app\.lab_values_auto_accept_gate\s*\(\s*\)\s*returns/i.test(sql))
  .at(-1);

describe('STORY-013 AC-6 the server floor', () => {
  it('STORY-013 AC-6 the number in the auto-accept gate equals the digital floor of thresholds.json', () => {
    expect(gate, 'no migration defines the gate').toBeDefined();
    const found = [...gate!.matchAll(/new\.confidence\s*<\s*(\d+(?:\.\d+)?)::real/g)].map((m) => Number(m[1]));
    expect(found).toEqual([shippedThresholds.autoAccept.digital]);
  });
  it('STORY-013 AC-6 the gate also downgrades a value with no confidence', () => {
    expect(gate).toMatch(/new\.confidence is null or new\.confidence </);
  });
});
