// Contrast and colour-vision check for docs/design/tokens.md (no dependencies). Run: node docs/design/tools/check-palettes.mjs
// Contrast: WCAG 2.2 relative luminance. Colour vision: Machado, Oliveira and Fernandes (2009) matrices at severity 1.0 in linear RGB,
// distance = Euclidean in OKLab x 100. Exit code 1 if any required contrast fails. --tables prints the markdown tables used in tokens.md.
export const palettes = {
  cool: {
    light: {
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
    },
    dark: {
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
    },
  },
  warm: {
    light: {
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
    },
    dark: {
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
    },
  },
};

const out = (line) => process.stdout.write(`${line}\n`);
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const lin = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (h) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const oklab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const sim = (h, k) => { const v = lin(h); return oklab(k ? MACHADO[k].map((row) => Math.min(1, Math.max(0, row[0] * v[0] + row[1] * v[1] + row[2] * v[2]))) : v); };
const dE = (a, b, k) => { const [x, y] = [sim(a, k), sim(b, k)]; return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

const STATUS = ['statusHigh', 'statusLow', 'statusInRange', 'statusUnverified', 'statusSourceDeleted', 'statusNoRange'];
const PAGE = ['surface', 'surfaceContainer', 'surfaceContainerHigh'];
/** [foreground, background, minimum] */
const PAIRS = [
  ...PAGE.flatMap((bg) => ['onSurface', 'onSurfaceVariant', 'primary', 'secondary', 'error', ...STATUS].map((fg) => [fg, bg, 4.5])),
  ...PAGE.flatMap((bg) => [['outline', bg, 3]]),
  ['onPrimary', 'primary', 4.5], ['onPrimaryContainer', 'primaryContainer', 4.5], ['onSecondary', 'secondary', 4.5], ['onSecondaryContainer', 'secondaryContainer', 4.5],
  ['onError', 'error', 4.5], ['onErrorContainer', 'errorContainer', 4.5],
  ...STATUS.flatMap((s) => [[`${s}OnContainer`, `${s}Container`, 8.5], [s, `${s}Container`, 4.5]]),
  ...[...PAGE, 'chartBandFill'].flatMap((bg) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`chartSeries${n}`, bg, 3])),
  ['outline', 'chartBandFill', 3], ['onSurface', 'chartBandFill', 4.5], ['onSurfaceVariant', 'chartBandFill', 4.5],
];
const SETS = ['cool', 'warm'].flatMap((p) => ['light', 'dark'].map((m) => [`${p} ${m}`, palettes[p][m]]));
const fails = SETS.flatMap(([name, c]) => PAIRS.filter(([f, b, n]) => contrast(c[f], c[b]) < n).map(([f, b, n]) => `${name}: ${f} on ${b} ${contrast(c[f], c[b]).toFixed(2)} < ${n}`));
// Series n and n + 4 have the same line pattern, so colour has to separate them: at least 8 in every simulation.
for (const [name, c] of SETS) for (const n of [1, 2, 3, 4]) {
  const d = Math.min(...['protan', 'deutan', 'tritan'].map((k) => dE(c[`chartSeries${n}`], c[`chartSeries${n + 4}`], k)));
  if (d < 8) fails.push(`${name}: chartSeries${n} and chartSeries${n + 4} share a line pattern and are ${d.toFixed(1)} apart (< 8)`);
}
const row = (cells) => `| ${cells.join(' | ')} |`;
const head = (cells) => `${row(cells)}\n${row(cells.map(() => '---'))}`;

if (process.argv.includes('--tables')) {
  out('VALUES'); out(head(['Token', 'Cool light', 'Cool dark', 'Warm light', 'Warm dark']));
  for (const k of Object.keys(palettes.cool.light)) out(row([`color.${k}`, ...SETS.map(([, c]) => c[k])]));
  out('CONTRAST'); out(head(['Foreground on background', 'Need', 'Cool light', 'Cool dark', 'Warm light', 'Warm dark']));
  for (const [f, b, n] of PAIRS) out(row([`${f} on ${b}`, n, ...SETS.map(([, c]) => contrast(c[f], c[b]).toFixed(2))]));
  const cvd = (title, keys) => {
    out(title); out(head(['Pair', 'Set', 'Normal', 'Protan', 'Deutan', 'Tritan']));
    for (const [name, c] of SETS.filter(([n]) => title !== 'CVD-STATUS' || n.startsWith('cool'))) for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++)
      out(row([`${keys[i]} / ${keys[j]}`, title === 'CVD-STATUS' ? name.split(' ')[1] : name, ...[undefined, 'protan', 'deutan', 'tritan'].map((k) => dE(c[keys[i]], c[keys[j]], k).toFixed(1))]));
  };
  cvd('CVD-STATUS', STATUS);
  cvd('CVD-SERIES', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chartSeries${n}`));
  out('CVD-ERROR'); out(head(['Pair', 'Mode', 'Normal', 'Protan', 'Deutan', 'Tritan']));
  for (const m of ['light', 'dark']) out(row(['statusHigh / error', m, ...[undefined, 'protan', 'deutan', 'tritan'].map((k) => dE(palettes.cool[m].statusHigh, palettes.cool[m].error, k).toFixed(1))]));
}
for (const [label, keys] of [['status', STATUS], ['series 1-8', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chartSeries${n}`)]]) {
  for (const [name, c] of SETS) {
    const worst = (k) => Math.min(...keys.flatMap((a, i) => keys.slice(i + 1).map((b) => dE(c[a], c[b], k))));
    out(`${name} ${label}: min distance normal ${worst().toFixed(1)}, protan ${worst('protan').toFixed(1)}, deutan ${worst('deutan').toFixed(1)}, tritan ${worst('tritan').toFixed(1)}`);
  }
}
out(`${PAIRS.length} pairs x ${SETS.length} sets = ${PAIRS.length * SETS.length} contrast checks, plus 16 same-pattern series checks: ${fails.length} fail`);
if (fails.length) { out(fails.join('\n')); process.exitCode = 1; }
