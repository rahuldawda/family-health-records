// STORY-103 AC1, AC3 (tokens.md 2.1, 3, 4, 5.2, 6): the four colour sets and the type and radius rows that change with them.
// The values below are copied from docs/design/tokens.md, so a value changed in code alone fails here. `color.scrim` (a colour with an opacity) is not pinned.
import { describe, expect, it } from 'vitest';
import * as ui from '../src/index.ts';

const coolLight = {
  surface: '#F3F4F6',
  surfaceContainer: '#FFFFFF',
  surfaceContainerHigh: '#E9EBEE',
  onSurface: '#101418',
  onSurfaceVariant: '#4B535C',
  primary: '#005E66',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCEFF0',
  onPrimaryContainer: '#002F33',
  secondary: '#44606A',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#DAE6EA',
  onSecondaryContainer: '#0D2026',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  outline: '#737B84',
  outlineVariant: '#DEE1E5',
  statusHigh: '#A04A00',
  statusHighContainer: '#FCEAD6',
  statusHighOnContainer: '#3F1E00',
  statusLow: '#383DA5',
  statusLowContainer: '#E5E8FA',
  statusLowOnContainer: '#121B52',
  statusInRange: '#1B7340',
  statusInRangeContainer: '#E0F1E8',
  statusInRangeOnContainer: '#082A18',
  statusUnverified: '#50535A',
  statusUnverifiedContainer: '#EBEDF0',
  statusUnverifiedOnContainer: '#20252B',
  statusSourceDeleted: '#611542',
  statusSourceDeletedContainer: '#F8E3EF',
  statusSourceDeletedOnContainer: '#41102B',
  statusNoRange: '#433700',
  statusNoRangeContainer: '#F1EACB',
  statusNoRangeOnContainer: '#2C2300',
  chartSeries1: '#005E66',
  chartSeries2: '#963A00',
  chartSeries3: '#C15B97',
  chartSeries4: '#476BE3',
  chartSeries5: '#7E7527',
  chartSeries6: '#8C3EB7',
  chartSeries7: '#542507',
  chartSeries8: '#1B294D',
  chartBandFill: '#E3E9EC',
} as const;
const coolDark = {
  surface: '#000000',
  surfaceContainer: '#17191C',
  surfaceContainerHigh: '#24272B',
  onSurface: '#F2F4F6',
  onSurfaceVariant: '#B7BEC6',
  primary: '#6FD3DA',
  onPrimary: '#00363B',
  primaryContainer: '#0B454B',
  onPrimaryContainer: '#CDF3F5',
  secondary: '#AFC8D0',
  onSecondary: '#17323A',
  secondaryContainer: '#2E474F',
  onSecondaryContainer: '#D6E8EE',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: '#7F8790',
  outlineVariant: '#2E3237',
  statusHigh: '#F37F2A',
  statusHighContainer: '#4F2A06',
  statusHighOnContainer: '#FFE5CC',
  statusLow: '#6AA0FD',
  statusLowContainer: '#262F6B',
  statusLowOnContainer: '#E2E6FF',
  statusInRange: '#69C585',
  statusInRangeContainer: '#11452C',
  statusInRangeOnContainer: '#D6F5E3',
  statusUnverified: '#BCC5D2',
  statusUnverifiedContainer: '#363B41',
  statusUnverifiedOnContainer: '#F2F4F6',
  statusSourceDeleted: '#D284C1',
  statusSourceDeletedContainer: '#57203F',
  statusSourceDeletedOnContainer: '#FBE0EE',
  statusNoRange: '#F2DF87',
  statusNoRangeContainer: '#463B0C',
  statusNoRangeOnContainer: '#F5ECC4',
  chartSeries1: '#6FD3DA',
  chartSeries2: '#FEA902',
  chartSeries3: '#E04D74',
  chartSeries4: '#4A80F4',
  chartSeries5: '#AD7D1A',
  chartSeries6: '#4CBA89',
  chartSeries7: '#D26BCA',
  chartSeries8: '#B1E871',
  chartBandFill: '#262B30',
} as const;
const warmLight = {
  surface: '#F4EFE9',
  surfaceContainer: '#FFFCF8',
  surfaceContainerHigh: '#EAE3DA',
  onSurface: '#241E1A',
  onSurfaceVariant: '#564C44',
  primary: '#55306B',
  onPrimary: '#FFFFFF',
  primaryContainer: '#EEE3F4',
  onPrimaryContainer: '#2D1140',
  secondary: '#6B5566',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#EFE0E9',
  onSecondaryContainer: '#27151F',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  outline: '#83776C',
  outlineVariant: '#DDD4C9',
  statusHigh: '#A04A00',
  statusHighContainer: '#FCEAD6',
  statusHighOnContainer: '#3F1E00',
  statusLow: '#383DA5',
  statusLowContainer: '#E5E8FA',
  statusLowOnContainer: '#121B52',
  statusInRange: '#1B7340',
  statusInRangeContainer: '#E0F1E8',
  statusInRangeOnContainer: '#082A18',
  statusUnverified: '#50535A',
  statusUnverifiedContainer: '#EBEDF0',
  statusUnverifiedOnContainer: '#20252B',
  statusSourceDeleted: '#611542',
  statusSourceDeletedContainer: '#F8E3EF',
  statusSourceDeletedOnContainer: '#41102B',
  statusNoRange: '#433700',
  statusNoRangeContainer: '#F1EACB',
  statusNoRangeOnContainer: '#2C2300',
  chartSeries1: '#55306B',
  chartSeries2: '#963A00',
  chartSeries3: '#C15B97',
  chartSeries4: '#476BE3',
  chartSeries5: '#7E7527',
  chartSeries6: '#8C3EB7',
  chartSeries7: '#542507',
  chartSeries8: '#1B294D',
  chartBandFill: '#ECE7DC',
} as const;
const warmDark = {
  surface: '#161210',
  surfaceContainer: '#211C19',
  surfaceContainerHigh: '#2E2823',
  onSurface: '#F1EAE3',
  onSurfaceVariant: '#C9BDB2',
  primary: '#D9B6EE',
  onPrimary: '#35124A',
  primaryContainer: '#48285C',
  onPrimaryContainer: '#F2E0FB',
  secondary: '#D3BFCB',
  onSecondary: '#382C33',
  secondaryContainer: '#50424A',
  onSecondaryContainer: '#F2DDE7',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: '#948779',
  outlineVariant: '#3A332D',
  statusHigh: '#F37F2A',
  statusHighContainer: '#4F2A06',
  statusHighOnContainer: '#FFE5CC',
  statusLow: '#6AA0FD',
  statusLowContainer: '#262F6B',
  statusLowOnContainer: '#E2E6FF',
  statusInRange: '#69C585',
  statusInRangeContainer: '#11452C',
  statusInRangeOnContainer: '#D6F5E3',
  statusUnverified: '#BCC5D2',
  statusUnverifiedContainer: '#363B41',
  statusUnverifiedOnContainer: '#F2F4F6',
  statusSourceDeleted: '#D284C1',
  statusSourceDeletedContainer: '#57203F',
  statusSourceDeletedOnContainer: '#FBE0EE',
  statusNoRange: '#F2DF87',
  statusNoRangeContainer: '#463B0C',
  statusNoRangeOnContainer: '#F5ECC4',
  chartSeries1: '#D9B6EE',
  chartSeries2: '#FEA902',
  chartSeries3: '#E04D74',
  chartSeries4: '#4A80F4',
  chartSeries5: '#AD7D1A',
  chartSeries6: '#4CBA89',
  chartSeries7: '#D26BCA',
  chartSeries8: '#B1E871',
  chartBandFill: '#2D2925',
} as const;

type Scheme = Record<string, string>;
const palettes = (): Record<'cool' | 'warm', Record<'light' | 'dark', Scheme>> => (ui as unknown as { palettes: Record<'cool' | 'warm', Record<'light' | 'dark', Scheme>> }).palettes;
const WANT = [['cool', 'light', coolLight], ['cool', 'dark', coolDark], ['warm', 'light', warmLight], ['warm', 'dark', warmDark]] as const;
const STATUS_AND_SERIES = Object.keys(coolLight).filter((k) => /^status|^chartSeries[2-8]$/.test(k));

describe('STORY-103 colour sets', () => {
  it.each(WANT)('STORY-103 AC1 %s %s has the values of tokens.md', (p, m, want) => {
    const got = palettes()[p][m];
    expect(Object.fromEntries(Object.keys(want).map((k) => [k, got[k]?.toUpperCase()]))).toEqual(want);
  });
  it('STORY-103 AC1 the four sets have the same role names, and `color` is Cool', () => {
    const names = Object.keys(palettes().cool.light).sort();
    for (const [p, m] of WANT) expect(Object.keys(palettes()[p][m]).sort()).toEqual(names);
    expect(ui.color).toEqual(palettes().cool);
  });
  it.each(['light', 'dark'] as const)('STORY-103 AC3 in %s every status colour and chart series 2 to 8 is the same in Cool and Warm', (m) => {
    expect(STATUS_AND_SERIES.length).toBe(25);
    for (const k of STATUS_AND_SERIES) expect([k, palettes().warm[m][k]]).toEqual([k, palettes().cool[m][k]]);
    expect(palettes().warm[m].primary).not.toBe(palettes().cool[m].primary);
  });
});

describe('STORY-103 type and shape (tokens.md 5.2, 6; team lead ruling on AC11: tokens.md wins)', () => {
  const t = (v: unknown) => v as Record<string, { size: number; lineHeight: number; weight: number }>;
  it('STORY-103 label, title and the new hero size', () => {
    expect(t(ui.type).label).toEqual({ size: 17, lineHeight: 24, weight: 500 });
    expect(t(ui.type).title).toEqual({ size: 20, lineHeight: 28, weight: 700 });
    expect(t(ui.type).hero).toEqual({ size: 56, lineHeight: 60, weight: 700 });
    expect(t(ui.typeCalm).title).toEqual({ size: 26, lineHeight: 34, weight: 700 });
    expect(t(ui.typeCalm).hero).toEqual({ size: 64, lineHeight: 68, weight: 700 });
  });
  it('STORY-103 AC11 body, headline and value sizes, touch targets and space do not change', () => {
    expect([ui.type.body.size, ui.type.bodySmall.size, ui.type.headline.size, ui.type.value.size]).toEqual([18, 16, 32, 36]);
    expect([ui.typeCalm.body.size, ui.typeCalm.headline.size, ui.typeCalm.value.size]).toEqual([22, 36, 44]);
    expect([ui.size.target, ui.size.targetCalm, ui.size.targetMain]).toEqual([48, 64, 56]);
    expect(Object.values(ui.space)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
  });
  it('STORY-103 groups and cards have radius 16', () => expect(ui.radius.md).toBe(16));
});
