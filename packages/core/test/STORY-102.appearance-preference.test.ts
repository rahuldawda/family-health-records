// STORY-102 AC1, AC2, AC6, AC8: the stored colours-and-mode choice. Contract for the builder, exported by @fhr/core:
// APPEARANCE_KEY = 'fhr.appearance', parseAppearance(raw) -> { palette, mode }, resolveMode(mode, deviceIsDark) -> 'light' | 'dark'.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.ts';

type Appearance = { palette: 'green' | 'wine' | 'blue' | 'graphite'; mode: 'system' | 'light' | 'dark' };
const api = core as unknown as { APPEARANCE_KEY: string; parseAppearance: (raw: string | null) => Appearance; resolveMode: (m: Appearance['mode'], dark: boolean) => 'light' | 'dark' };

describe('STORY-102 appearance preference', () => {
  it('STORY-102 AC1 nothing stored is Green and Same as device', () => {
    expect(api.APPEARANCE_KEY).toBe('fhr.appearance');
    expect(api.parseAppearance(null)).toEqual({ palette: 'green', mode: 'system' });
  });
  it.each(['green', 'wine', 'blue', 'graphite'].flatMap((p) => ['system', 'light', 'dark'].map((m) => [p, m])))('STORY-102 AC1 a stored %s / %s is read back', (palette, mode) => {
    expect(api.parseAppearance(JSON.stringify({ palette, mode }))).toEqual({ palette, mode });
  });
  it.each<[string, Appearance]>([
    ['{"palette":"pink","mode":"dark"}', { palette: 'green', mode: 'dark' }],
    ['{"palette":"wine","mode":"dim"}', { palette: 'wine', mode: 'system' }],
    ['{"mode":"light"}', { palette: 'green', mode: 'light' }],
    ['{"palette":"blue"}', { palette: 'blue', mode: 'system' }],
    ['{"palette":"warm","mode":"dark","x":1}', { palette: 'green', mode: 'dark' }], // the choice of before this story: its mode is kept,
    ['not json', { palette: 'green', mode: 'system' }],
    ['null', { palette: 'green', mode: 'system' }],
    ['"warm"', { palette: 'green', mode: 'system' }],
    ['', { palette: 'green', mode: 'system' }],
  ])('STORY-102 AC2 %s: only the unreadable setting is reset, and nothing throws', (raw, want) => {
    expect(api.parseAppearance(raw)).toEqual(want);
  });
  it('STORY-102 AC6 Same as device follows the device; Light and Dark ignore it', () => {
    for (const dark of [true, false]) {
      expect(api.resolveMode('system', dark)).toBe(dark ? 'dark' : 'light');
      expect(api.resolveMode('light', dark)).toBe('light');
      expect(api.resolveMode('dark', dark)).toBe('dark');
    }
  });
  it('STORY-102 AC8 nothing of the choice is in the export or the log codes', () => {
    api.parseAppearance(null); // the module exists; the scan below is what guards it
    const root = join(import.meta.dirname, '../src');
    const exportFiles = readdirSync(join(root, 'export'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(exportFiles.length).toBeGreaterThan(0);
    for (const f of exportFiles) expect(readFileSync(join(root, 'export', f), 'utf8')).not.toMatch(/appearance|palette/i);
    expect(readFileSync(join(root, 'log-codes.json'), 'utf8')).not.toMatch(/appearance|palette/i);
  });
});
