// STORY-103 AC1, AC3 (tokens.md 2.1, 3, 4, 5.2, 6): the four colour sets and the type and radius rows that change with them.
// The values below are copied from docs/design/tokens.md, so a value changed in code alone fails here. `color.scrim` (a colour with an opacity) is not pinned.
import { describe, expect, it } from 'vitest';
import * as ui from '../src/index.ts';

const SETS_WANTED = {
  light: { surface: '#F4F6F6', surfaceContainer: '#FFFFFF', hover: '#E9EDEC', pressed: '#DFE5E3', ink: '#121716', ink2: '#48514F', ink3: '#5F6866', disabled: '#98A19F', line: '#DCE1E0', edge: '#77827F', track: '#C6CECC', band: '#77827F', rangeFill: '#EDF1F0', chip: '#D9DFDD', high: '#98471B', low: '#3A5889', error: '#AE1F2B', onInk: '#FFFFFF' },
  dark: { surface: '#0E1211', surfaceContainer: '#181D1C', hover: '#222827', pressed: '#2B3231', ink: '#EDF1EF', ink2: '#AEB7B4', ink3: '#929C99', disabled: '#5E6866', line: '#2A3130', edge: '#75807D', track: '#3A4341', band: '#75807D', rangeFill: '#212827', chip: '#333B39', high: '#DE9F78', low: '#9DB4DB', error: '#F2918F', onInk: '#0E1211' },
} as const;
/** The emergency card and the filled button, the only things a colour changes. */
const THEMES_WANTED = {
  green: { light: { card: '#12362D', accent: '#1B4A3E' }, dark: { card: '#15392F', accent: '#275A4B' } },
  wine: { light: { card: '#4B1E27', accent: '#652A36' }, dark: { card: '#4F2029', accent: '#793643' } },
  blue: { light: { card: '#123149', accent: '#1B4462' }, dark: { card: '#15344C', accent: '#265376' } },
  graphite: { light: { card: '#2B302F', accent: '#3B4241' }, dark: { card: '#2D3332', accent: '#495150' } },
} as const;

type Scheme = Record<string, string>;
type Name = keyof typeof THEMES_WANTED;
const palettes = (): Record<Name, Record<'light' | 'dark', Scheme>> => (ui as unknown as { palettes: Record<Name, Record<'light' | 'dark', Scheme>> }).palettes;
const WANT = (Object.keys(THEMES_WANTED) as Name[]).flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));

describe('STORY-103 colour sets', () => {
  it.each(WANT)('STORY-103 STORY-132 AC1 %s %s has the values of docs/design/look/components.md', (p, m) => {
    const want = { ...SETS_WANTED[m], ...THEMES_WANTED[p][m] } as Scheme;
    const got = palettes()[p][m];
    expect(Object.fromEntries(Object.keys(want).map((k) => [k, got[k]?.toUpperCase()]))).toEqual(want);
  });
  it('STORY-103 AC1 the sets have the same role names, and `color` is Green', () => {
    const names = Object.keys(palettes().green.light).sort();
    for (const [p, m] of WANT) expect(Object.keys(palettes()[p][m]).sort()).toEqual(names);
    expect(ui.color).toEqual(palettes().green);
  });
  it.each(['light', 'dark'] as const)('STORY-103 AC3 in %s every status colour and chart series is the same in every colour', (m) => {
    const keys = Object.keys(palettes().green[m]).filter((k) => /^status|^chartSeries/.test(k));
    expect(keys.length).toBeGreaterThanOrEqual(25);
    for (const p of ['wine', 'blue', 'graphite'] as const) {
      for (const k of keys) expect([k, palettes()[p][m][k]]).toEqual([k, palettes().green[m][k]]);
      expect(palettes()[p][m]['accent']).not.toBe(palettes().green[m]['accent']);
    }
  });
});

describe('STORY-103 type and shape (tokens.md 5.2, 6; team lead ruling on AC11: tokens.md wins)', () => {
  const t = (v: unknown) => v as Record<string, { size: number; lineHeight: number; weight: number }>;
  it('STORY-103 label, title and the new hero size', () => {
    expect(t(ui.type).label).toMatchObject({ size: 15, lineHeight: 20, weight: 500 });
    expect(t(ui.type).title).toMatchObject({ size: 15, lineHeight: 20, weight: 500 });
    expect(t(ui.type).hero).toMatchObject({ size: 56, lineHeight: 56, weight: 400 });
    expect(t(ui.typeCalm).title).toEqual({ size: 26, lineHeight: 34, weight: 700 });
    expect(t(ui.typeCalm).hero).toEqual({ size: 64, lineHeight: 68, weight: 700 });
  });
  it('STORY-103 AC11 body, headline and value sizes, touch targets and space', () => {
    expect([ui.type.body.size, ui.type.bodySmall.size, ui.type.headline.size, ui.type.value.size]).toEqual([15, 13, 24, 24]);
    expect([ui.typeCalm.body.size, ui.typeCalm.headline.size, ui.typeCalm.value.size]).toEqual([22, 36, 44]);
    expect([ui.size.target, ui.size.targetCalm, ui.size.targetMain]).toEqual([48, 64, 48]);
    expect(Object.values(ui.space)).toEqual([4, 8, 12, 16, 24, 32, 48, 64, 96]);
  });
  it('STORY-103 STORY-132 surfaces have radius 20, controls 10; Calm keeps 16', () => expect([ui.radius.surface, ui.radius.control, ui.radiusInCalm.surface]).toEqual([20, 10, 16]));
});
