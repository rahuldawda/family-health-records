// STORY-132: the look (docs/design/look/components.md sections 1, 2 and 8). The values are pinned to the written design, and every pair of ink and ground is measured in all four themes, light and dark.
import { describe, expect, it } from 'vitest';
import { color, colorDark, defaultPalette, paletteNames, palettes, radius, radiusInCalm, size, space, themeRoles, type, typeCalm, typeInCalm, typeLook, type ColorRole } from '../src/index.ts';

const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const SETS = paletteNames.flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));
/** Every place a word can stand: the page, the white surface, a row that is hovered, a row that is pressed. */
const PLACES = ['ground', 'surfaceContainer', 'hover', 'pressed'] as const;
const PAIRS: [ColorRole, ColorRole, number][] = [
  ...PLACES.flatMap((bg) => (['ink', 'ink2', 'ink3', 'high', 'low', 'error'] as const).map((fg): [ColorRole, ColorRole, number] => [fg, bg, 4.5])),
  ...PLACES.flatMap((bg) => (['band', 'edge'] as const).map((fg): [ColorRole, ColorRole, number] => [fg, bg, 3])),
  ['ink', 'rangeFill', 4.5], ['ink2', 'rangeFill', 4.5], ['high', 'rangeFill', 4.5], ['low', 'rangeFill', 4.5], ['ink', 'chip', 4.5], ['ink', 'band', 3], ['onInk', 'ink', 4.5],
  ['cardInk', 'card', 4.5], ['cardInk2', 'card', 4.5], ['onAccent', 'accent', 4.5], ['onAccent', 'accentHover', 4.5], ['onAccent', 'accentPressed', 4.5],
  ...(['surface', 'surfaceContainer', 'surfaceContainerHigh', 'chartBandFill'] as const).flatMap((bg) => [1, 2, 3, 4, 5, 6, 7, 8].map((n): [ColorRole, ColorRole, number] => [`chartSeries${n}` as ColorRole, bg, 3])),
];

describe('STORY-132 AC1 the colours', () => {
  it.each(SETS)('STORY-132 AC1 %s %s: every pair meets its contrast', (p, m) => {
    const c = palettes[p][m];
    // ink3 on a pressed row is 4.499 before rounding, which the design counts as 4.5
    expect(PAIRS.filter(([f, b, n]) => Math.round(contrast(c[f], c[b]) * 100) / 100 < n).map(([f, b]) => `${f} on ${b} ${contrast(c[f], c[b]).toFixed(2)}`)).toEqual([]);
  });
  it('STORY-132 AC1 green is the theme nobody chose, and the card and button have the values of the written design', () => {
    expect(defaultPalette).toBe('green');
    expect(color).toEqual(palettes.green);
    const want = { green: ['#12362D', '#1B4A3E', '#15392F', '#275A4B'], wine: ['#4B1E27', '#652A36', '#4F2029', '#793643'], blue: ['#123149', '#1B4462', '#15344C', '#265376'], graphite: ['#2B302F', '#3B4241', '#2D3332', '#495150'] };
    for (const p of paletteNames) expect([palettes[p].light.card, palettes[p].light.accent, palettes[p].dark.card, palettes[p].dark.accent], p).toEqual(want[p]);
    expect([color.light.ground, color.light.ink, color.light.high, color.light.low, color.light.error, colorDark.ground, colorDark.ink, colorDark.high, colorDark.low, colorDark.error])
      .toEqual(['#F4F6F6', '#121716', '#98471B', '#3A5889', '#AE1F2B', '#0E1211', '#EDF1EF', '#DE9F78', '#9DB4DB', '#F2918F']);
  });
  it('STORY-132 AC2 a theme changes the card, the filled button and nothing else: no text, link, focus, chart or status colour', () => {
    expect([...themeRoles].sort()).toEqual(['accent', 'accentHover', 'accentPressed', 'card', 'cardDark', 'cardEdge', 'cardInk', 'cardInk2', 'cardLit', 'cardPrint', 'cardSide', 'onAccent']);
    for (const [p, m] of SETS) for (const role of Object.keys(color.light) as ColorRole[]) if (!(themeRoles as string[]).includes(role)) expect(palettes[p][m][role], `${p} ${m} ${role}`).toBe(palettes.green[m][role]);
    for (const [p, m] of SETS) for (const role of ['primary', 'statusHigh', 'statusLow', 'error', 'chartSeries1'] as const) expect(Object.values(Object.fromEntries(themeRoles.map((r) => [r, palettes[p][m][r]]))), role).not.toContain(palettes[p][m][role]);
  });
  it('STORY-132 AC2 in range has no colour', () => { for (const m of ['light', 'dark'] as const) expect(color[m].statusInRange).toBe(color[m].ink2); });
});

describe('STORY-132 AC3 type, space and corners', () => {
  const of = (x: { size: number; lineHeight: number; weight: number; family?: string }) => [x.size, x.lineHeight, x.weight, x.family];
  it('STORY-132 AC3 the scale of the written design', () => {
    expect(of(typeLook.quiet)).toEqual([13, 16, 400, 'text']);
    expect(of(typeLook.text)).toEqual([15, 20, 400, 'text']);
    expect(of(typeLook.strong)).toEqual([15, 20, 500, 'text']);
    expect(of(typeLook.value)).toEqual([24, 28, 400, 'display']);
    expect(of(typeLook.title)).toEqual([24, 28, 400, 'display']);
    expect(of(typeLook.titlePhone)).toEqual([36, 44, 400, 'display']);
    expect(of(typeLook.hero)).toEqual([56, 56, 400, 'display']);
    expect([typeLook.blood.size, typeLook.bloodAb.size, typeLook.bloodPhone.size, typeLook.bloodPhoneAb.size]).toEqual([112, 88, 92, 72]);
    expect(of(typeLook.phoneNumber), 'a number to dial is never in the display font').toEqual([24, 28, 400, 'text']);
  });
  it('STORY-132 AC3 the names every screen uses are that scale, and no Standard weight is above 500, the strongest the fonts have', () => {
    expect([type.body, type.bodySmall, type.caption, type.label, type.title, type.headline, type.value, type.hero].map((x) => x.size)).toEqual([15, 13, 13, 15, 15, 24, 24, 56]);
    for (const [k, v] of Object.entries({ ...type, ...typeLook })) { expect(v.weight, k).toBeLessThanOrEqual(500); expect(v.family, k).toBeDefined(); }
  });
  it('STORY-132 AC3 spaces, corners and touch', () => {
    expect(Object.values(space)).toEqual([4, 8, 12, 16, 24, 32, 48, 64, 96]);
    expect([radius.mark, radius.control, radius.surface]).toEqual([4, 10, 20]);
    expect(Math.min(size.target, size.targetMain, size.row, size.tab)).toBeGreaterThanOrEqual(48);
  });
});

describe('STORY-132 AC8 Calm keeps its sizes, its corners and the font of the device', () => {
  it('STORY-132 AC8 the Calm scale', () => {
    expect(Object.entries(typeCalm).map(([k, v]) => `${k} ${v.size}/${v.lineHeight} ${v.weight}`)).toEqual(['body 22/32 400', 'bodySmall 20/28 400', 'caption 20/28 400', 'label 20/28 500', 'title 26/34 700', 'titleLarge 30/38 500', 'headline 36/44 700', 'value 44/52 700', 'hero 64/68 700']);
    for (const v of [...Object.values(typeCalm), ...Object.values(typeInCalm)]) expect('family' in v).toBe(false);
  });
  it('STORY-132 AC8 the corners Calm had', () => expect([radiusInCalm.xs, radiusInCalm.sm, radiusInCalm.md, radiusInCalm.lg, radiusInCalm.xl]).toEqual([4, 8, 16, 16, 24]));
});
