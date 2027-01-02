// STORY-103 AC2, AC4 (tokens.md 3, Appendix A): every pair of the pair list meets its ratio in all four sets, from the values @fhr/ui exports.
// The pair list is the one of docs/design/tools/check-palettes.mjs. The range-line marker is drawn inside a surfaceContainer ring, so status on that fill is in the list already.
import { describe, expect, it } from 'vitest';
import * as ui from '../src/index.ts';

type Scheme = Record<string, string>;
type Pair = [fg: string, bg: string, min: number];
const PAGE = ['surface', 'surfaceContainer', 'surfaceContainerHigh'];
const STATUS = ['statusHigh', 'statusLow', 'statusInRange', 'statusUnverified', 'statusSourceDeleted', 'statusNoRange'];
const SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chartSeries${n}`);
const PAIRS: Pair[] = [
  ...PAGE.flatMap((bg) => ['onSurface', 'onSurfaceVariant', 'primary', 'secondary', 'error', ...STATUS].map((fg): Pair => [fg, bg, 4.5])),
  ...PAGE.map((bg): Pair => ['outline', bg, 3]),
  ['onPrimary', 'primary', 4.5], ['onPrimaryContainer', 'primaryContainer', 4.5], ['onSecondary', 'secondary', 4.5], ['onSecondaryContainer', 'secondaryContainer', 4.5],
  ['onError', 'error', 4.5], ['onErrorContainer', 'errorContainer', 4.5],
  ...STATUS.flatMap((s): Pair[] => [[`${s}OnContainer`, `${s}Container`, 4.5], [s, `${s}Container`, 4.5]]),
  ...[...PAGE, 'chartBandFill'].flatMap((bg) => SERIES.map((s): Pair => [s, bg, 3])),
  ['outline', 'chartBandFill', 3], ['onSurface', 'chartBandFill', 4.5], ['onSurfaceVariant', 'chartBandFill', 4.5],
];

const lin = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
const lum = (h: string) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
/** A role that is missing fails, never passes. */
const failures = (c: Scheme): string[] => PAIRS.filter(([f, b, n]) => !c[f] || !c[b] || !(contrast(c[f]!, c[b]!) >= n)).map(([f, b, n]) => `${f} on ${b} < ${n}`);

const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const oklab = ([r, g, b]: number[]) => {
  const l = Math.cbrt(0.4122214708 * r! + 0.5363325363 * g! + 0.0514459929 * b!);
  const m = Math.cbrt(0.2119034982 * r! + 0.6806995451 * g! + 0.1073969566 * b!);
  const s = Math.cbrt(0.0883024619 * r! + 0.2817188376 * g! + 0.6299787005 * b!);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const sim = (h: string, k?: keyof typeof MACHADO) => { const v = lin(h); return oklab(k ? MACHADO[k].map((row) => Math.min(1, Math.max(0, row[0]! * v[0] + row[1]! * v[1] + row[2]! * v[2]))) : v); };
const distance = (a: string, b: string, k?: keyof typeof MACHADO) => { const [x, y] = [sim(a, k), sim(b, k)]; return 100 * Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!); };

const set = (p: string, m: 'light' | 'dark'): Scheme => (ui as unknown as { palettes: Record<string, Record<string, Scheme>> }).palettes[p]![m]!;
const SETS = ['green', 'wine', 'blue', 'graphite'].flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));

describe('STORY-103 contrast and colour vision', () => {
  it.each(SETS)('STORY-103 AC2 %s %s: every pair meets its ratio', (p, m) => expect(failures(set(p, m))).toEqual([]));
  it('STORY-103 AC2 the check fails when one value drops below its threshold', () => {
    const good = set('green', 'light');
    expect(failures({ ...good, onSurfaceVariant: '#9AA0A6' })).toContain('onSurfaceVariant on surface < 4.5');
    expect(failures({ ...good, statusHighOnContainer: '#B98E77' })).toContain('statusHighOnContainer on statusHighContainer < 4.5');
    const { outline: _gone, ...missing } = good;
    expect(failures(missing)).toContain('outline on surface < 3');
  });
  it.each(SETS)('STORY-103 AC4 STORY-132 AC2 %s %s: High and Low, the two with a colour, are at least 6 apart for protan, deutan and tritan sight', (p, m) => {
    const c = set(p, m);
    const close: string[] = [];
    const COLOURED = ['statusHigh', 'statusLow'];
    COLOURED.forEach((a, i) => COLOURED.slice(i + 1).forEach((b) => (['protan', 'deutan', 'tritan'] as const).forEach((k) => { const d = distance(c[a]!, c[b]!, k); if (!(d >= 6)) close.push(`${a}/${b} ${k} ${d.toFixed(1)}`); })));
    expect(close).toEqual([]);
  });
  it.each(SETS)('STORY-103 AC4 %s %s: series with the same line pattern (n and n+4) are at least 8 apart', (p, m) => {
    const c = set(p, m);
    for (const n of [1, 2, 3, 4]) for (const k of ['protan', 'deutan', 'tritan'] as const) expect(distance(c[`chartSeries${n}`]!, c[`chartSeries${n + 4}`]!, k)).toBeGreaterThanOrEqual(8);
  });
});
