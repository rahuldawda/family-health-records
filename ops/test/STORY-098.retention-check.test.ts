// Unit: mocked bucket listing, no network.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkRetention } from '../retention-check.ts';

const now = new Date('2026-12-19T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const H = 3_600_000, D = 24 * H;
const obj = (key: string, ageMs: number, extra: object = {}) => ({ key, lastModified: ago(ageMs), ...extra });

describe('STORY-098 retention check (ops/retention-check.ts)', () => {
  it('STORY-098 AC5 passes when the newest seven dumps are all 7 days old or younger', () => {
    const listing = Array.from({ length: 7 }, (_, i) => obj(`db-2026-12-${String(19 - i).padStart(2, '0')}.dump.age`, i * D + H));
    expect(checkRetention(listing, now)).toEqual({ ok: true, tooOld: 0 });
  });

  it('STORY-098 AC5 passes at exactly 7 days and fails one second later', () => {
    expect(checkRetention([obj('db-2026-12-12.dump.age', 7 * D)], now).ok).toBe(true);
    const r = checkRetention([obj('db-2026-12-12.dump.age', 7 * D + 1000)], now);
    expect(r).toEqual({ ok: false, tooOld: 1 });
  });

  it('STORY-098 AC5 fails when a dump 8 days old is still listed, and counts how many are too old', () => {
    const listing = [obj('db-2026-12-19.dump.age', H), obj('db-2026-12-11.dump.age', 8 * D), obj('db-2026-12-10.dump.age', 9 * D)];
    expect(checkRetention(listing, now)).toEqual({ ok: false, tooOld: 2 });
  });

  it('STORY-098 AC5 a hidden (not yet deleted) old dump version still counts as too old', () => {
    const listing = [obj('db-2026-12-19.dump.age', H), obj('db-2026-12-10.dump.age', 9 * D, { hidden: true })];
    expect(checkRetention(listing, now).ok).toBe(false);
  });

  it('STORY-098 AC5 ignores objects that are not dumps (for example tombstones/)', () => {
    const listing = [obj('db-2026-12-19.dump.age', H), obj('tombstones/2026-11-01.json', 40 * D)];
    expect(checkRetention(listing, now)).toEqual({ ok: true, tooOld: 0 });
  });

  it('STORY-098 AC5 an empty bucket passes this check (freshness is checked by the restore-test job, STORY-098 AC7)', () => {
    expect(checkRetention([], now)).toEqual({ ok: true, tooOld: 0 });
  });

  it('STORY-098 AC5 the maximum age is a parameter that defaults to 7 days', () => {
    expect(checkRetention([obj('db-2026-12-16.dump.age', 3 * D)], now, 2).ok).toBe(false);
    expect(checkRetention([obj('db-2026-12-16.dump.age', 3 * D)], now, 7).ok).toBe(true);
  });

  it('STORY-098 AC5 the CLI reads a JSON listing on stdin and prints only PASS or FAIL (exit 0 or 1)', () => {
    const run = (listing: unknown[]) => spawnSync(process.execPath, [resolve(import.meta.dirname, '../retention-check.ts'), '--stdin'], {
      input: JSON.stringify(listing), encoding: 'utf8', env: { PATH: process.env.PATH ?? '', RETENTION_NOW: now.toISOString() },
    });
    const ok = run([obj('db-2026-12-19.dump.age', H)]);
    expect([ok.status, ok.stdout]).toEqual([0, 'PASS\n']);
    const bad = run([obj('db-2026-12-01.dump.age', 18 * D)]);
    expect([bad.status, bad.stdout]).toEqual([1, 'FAIL\n']);
  });
});
