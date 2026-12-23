// Golden harness (S5-A2, qa-lead): the synthetic fixtures of fixtures/reports, the PDF.js text layer as a TEST-ONLY Node adapter, and the one matching rule every golden test uses
// (docs/architecture/DOCUMENT_PIPELINE.md 15.2). Nothing here is product code: the product reads text through the PdfInspector port. Synthetic data only.
// Needs `pdfjs-dist` (the chore/s5-deps-pdf PR); the legacy build is the one that runs in Node.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ExtractedValue } from '../../src/extraction/extract.ts';
import type { PositionedText } from '../../src/extraction/parse.ts';

export const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
export const FIXTURES = join(ROOT, 'fixtures/reports');

export interface ExpectedValue {
  marker_code: string; raw_name: string; value_text: string; value: number | null; unit: string; ref_range_text: string; ref_low: number | null; ref_high: number | null;
  flag: 'H' | 'L' | null; page: number; panel: string;
}
export interface Expected {
  fixture_id: string; description: string; layout_tags: string[]; source_type: 'digital_pdf' | 'scanned_pdf' | 'image';
  document: { type: string; date: string; lab_name: string; doctor: string; patient_name: string; handwritten: boolean };
  pages: { page: number; kind: string; must_keep: boolean }[]; values: ExpectedValue[]; must_not_merge?: string[][];
}
export interface Fixture { id: string; dir: string; expected: Expected; pdf: string | null }

export function loadFixtures(): Fixture[] {
  return readdirSync(FIXTURES).filter((d) => existsSync(join(FIXTURES, d, 'expected.json'))).sort().map((id) => {
    const dir = join(FIXTURES, id);
    const pdf = join(dir, 'report.pdf');
    return { id, dir, expected: JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected, pdf: existsSync(pdf) ? pdf : null };
  });
}
/** Fixtures whose text layer the parser reads (born-digital PDFs). Scans and photos need OCR (slice 6). */
export const digitalFixtures = (): Fixture[] => loadFixtures().filter((f) => f.expected.source_type === 'digital_pdf' && f.pdf !== null);

/** The text layer of every page, in points, origin top-left (`y` is the top of the item). The only code in the repo that knows PDF.js. */
export async function textLayer(fx: Fixture): Promise<PositionedText[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(fx.pdf!)), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const pages: PositionedText[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = tc.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i)
        .map((i) => ({ text: i.str, x: i.transform[4]!, y: vp.height - i.transform[5]! - i.height, w: i.width, h: i.height }));
      pages.push({ page: p, width: vp.width, height: vp.height, items, images: [] }); // the synthetic digital fixtures paint no image; a real adapter reports the page's images
    }
  } finally { await task.destroy(); }
  return pages;
}

// ---------- matching predicted values to expected ones
/** whitespace collapsed and NFKC applied: the micro sign (U+00B5) and the Greek mu (U+03BC) that a PDF font reports are one letter */
export const ws = (s: string | null | undefined): string => (s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
export interface Pair { expected: ExpectedValue; predicted: ExtractedValue; fieldsOk: boolean; wrong: string[] }
export interface MatchOutcome { pairs: Pair[]; missing: ExpectedValue[]; extra: ExtractedValue[] }

/** One-to-one pairing in reading order: first by (marker_code, printed value), then a value left over on the same page and marker is paired as a wrong value. Page is NOT part of the key, so a wrong page is visible. */
export function matchValues(expected: ExpectedValue[], predicted: ExtractedValue[]): MatchOutcome {
  const order = (a: { page: number; bbox?: number[] }, b: { page: number; bbox?: number[] }) => a.page - b.page || (a.bbox?.[1] ?? 0) - (b.bbox?.[1] ?? 0);
  const preds = [...predicted].sort(order);
  const used = new Set<number>(); const pairs: Pair[] = []; const left: ExpectedValue[] = [];
  const check = (e: ExpectedValue, p: ExtractedValue): string[] => {
    const bad: string[] = [];
    if (p.marker_code !== e.marker_code) bad.push('marker_code');
    if (ws(p.raw_name) !== ws(e.raw_name)) bad.push('raw_name');
    if (ws(p.value_original) !== ws(e.value_text)) bad.push('value_text');
    if (ws(p.unit_original) !== ws(e.unit)) bad.push('unit');
    if (ws(p.ref_range_text) !== ws(e.ref_range_text)) bad.push('ref_range_text');
    if ((p.flag ?? null) !== e.flag) bad.push('flag');
    return bad;
  };
  for (const e of expected) {
    const i = preds.findIndex((p, k) => !used.has(k) && p.marker_code === e.marker_code && ws(p.value_original) === ws(e.value_text));
    if (i < 0) { left.push(e); continue; }
    used.add(i); const wrong = check(e, preds[i]!); pairs.push({ expected: e, predicted: preds[i]!, fieldsOk: wrong.length === 0, wrong });
  }
  const missing: ExpectedValue[] = [];
  for (const e of left) {
    const i = preds.findIndex((p, k) => !used.has(k) && p.page === e.page && p.marker_code === e.marker_code);
    if (i < 0) { missing.push(e); continue; }
    used.add(i); const wrong = check(e, preds[i]!); pairs.push({ expected: e, predicted: preds[i]!, fieldsOk: wrong.length === 0, wrong });
  }
  return { pairs, missing, extra: preds.filter((_, k) => !used.has(k)) };
}
export const wilsonLower = (k: number, n: number, z = 1.96): number => {
  if (n === 0) return 0;
  const p = k / n; const d = 1 + (z * z) / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
};
export interface GoldenConfig { floors: { recall: number; precision: number; markerRecall: number; locationRate: number; contextRecall: number }; targets: Partial<Record<'recall' | 'precision' | 'markerRecall' | 'locationRate' | 'contextRecall', number | null>> }
export const goldenConfig = (): GoldenConfig => JSON.parse(readFileSync(new URL('./golden.config.json', import.meta.url), 'utf8')) as GoldenConfig;
/** The target of a metric: the configured one, never below the floor the qa-lead fixed. */
export const targetOf = (name: keyof GoldenConfig['floors']): number => Math.max(goldenConfig().floors[name], goldenConfig().targets[name] ?? 0);

export interface Run { fx: Fixture; pages: PositionedText[]; values: ExtractedValue[]; out: MatchOutcome }
let cache: Promise<Run[]> | null = null;
/** Every digital fixture, run once per test file (the parser is pure, so a second run gives the same answer). */
export function goldenRuns(extract: (pages: PositionedText[]) => ExtractedValue[]): Promise<Run[]> {
  cache ??= (async () => {
    const runs: Run[] = [];
    for (const fx of digitalFixtures()) {
      const pages = await textLayer(fx);
      const values = extract(pages);
      runs.push({ fx, pages, values, out: matchValues(fx.expected.values, values) });
    }
    return runs;
  })();
  return cache;
}
