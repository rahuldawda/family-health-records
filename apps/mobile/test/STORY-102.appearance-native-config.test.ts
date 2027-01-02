// STORY-102 AC14, AC15 (Android; docs/design/appearance.md section 4). Contract: apps/mobile/plugins/with-appearance.ts exports
// appearanceColorResources() -> { values: { fhr_surface_cool, fhr_surface_warm }, valuesNight: {...} }, used by the plugin it also exports as default.
// Which platform call applies the mode is not pinned (team lead ruling): the cold-start flow proves the behaviour.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as ui from '@fhr/ui';

const root = join(import.meta.dirname, '..');
const sources = (dir: string) => readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f));

describe('STORY-102 start-up (Android)', () => {
  it('STORY-102 AC14 only the appearance provider reads the device colour scheme', () => {
    const readers = [...sources('src'), ...sources('app')].filter((f) => /\buseColorScheme\b/.test(readFileSync(join(root, f), 'utf8')));
    expect(readers).toEqual([join('src', 'appearance.tsx')]);
  });
  it('STORY-102 AC15 the four colours have window colours for light and dark, equal to the tokens', async () => {
    const path = '../plugins/with-appearance.ts';
    const { appearanceColorResources } = (await import(/* @vite-ignore */ path)) as { appearanceColorResources: () => { values: Record<string, string>; valuesNight: Record<string, string> } };
    const p = (ui as unknown as { palettes: Record<string, Record<string, Record<string, string>>> }).palettes;
    expect(appearanceColorResources()).toEqual({
      values: Object.fromEntries(['green', 'wine', 'blue', 'graphite'].map((n) => [`fhr_surface_${n}`, p[n]!['light']!['surface']])),
      valuesNight: Object.fromEntries(['green', 'wine', 'blue', 'graphite'].map((n) => [`fhr_surface_${n}`, p[n]!['dark']!['surface']])),
    });
  });
  it('STORY-102 AC15 the app config uses the plugin', () => expect(readFileSync(join(root, 'app.config.ts'), 'utf8')).toContain('with-appearance'));
});
