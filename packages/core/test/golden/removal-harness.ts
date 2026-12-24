// Golden harness for page removal (S5-A4, qa-lead): the digital fixtures of fixtures/reports as PositionedText per page, and a TEST-ONLY stand-in for the one measurement the text layer cannot give,
// the share of the page covered by drawn shapes (the web adapter will measure it from the PDF.js operator list; this is the same idea in Node). Everything else goes through the product functions
// evidenceOf, classifyPages and planRemoval, so the golden tests exercise the product end to end. Nothing here reads expected.json to decide anything: expected.json is only the answer key the tests compare to.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { classifyPages, evidenceOf, type PageClass, type RemovalThresholds } from '../../src/extraction/classify.ts';
import { planRemoval, type RemovalPlan } from '../../src/extraction/removal.ts';
import { paintsPicture } from '../../src/extraction/text-source.ts';
import { blankPages } from '../../src/pdf/blank.ts';
import { pageImages } from '../../src/pdf/graphics.ts';

export const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
export const FIXTURES = join(ROOT, 'fixtures/reports');
export interface Fx { id: string; pdf: string; expected: { source_type: string; pages: { page: number; kind: string; must_keep: boolean }[]; expected_removed_pages: number[]; values: { page: number }[] } }
export function digitalFixtures(): Fx[] {
  return readdirSync(FIXTURES).filter((d) => existsSync(join(FIXTURES, d, 'expected.json')) && existsSync(join(FIXTURES, d, 'report.pdf'))).sort().map((id) => ({
    id, pdf: join(FIXTURES, id, 'report.pdf'), expected: JSON.parse(readFileSync(join(FIXTURES, id, 'expected.json'), 'utf8')) as Fx['expected'],
  })).filter((f) => f.expected.source_type === 'digital_pdf');
}
export const bytesOf = (f: Fx) => new Uint8Array(readFileSync(f.pdf));

/** The text of every page in points, origin top-left, plus the share of the page covered by drawn shapes of some size (a stand-in for the adapter's measurement). */
export async function pagesOf(bytes: Uint8Array) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const out: { text: { page: number; width: number; height: number; items: { text: string; x: number; y: number; w: number; h: number }[] }; graphicsAreaFraction: number }[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p); const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = tc.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i)
        .filter((i) => i.str.trim() !== '').map((i) => ({ text: i.str, x: i.transform[4]!, y: vp.height - i.transform[5]! - i.height, w: i.width, h: i.height }));
      const ol = await page.getOperatorList();
      let area = 0; // the area of every drawn shape at least 20 pt wide and 20 pt high (a chart frame, a bar, a filled box); hairline rules and tick marks are not graphics here
      ol.fnArray.forEach((fn, i) => {
        if (fn !== pdfjs.OPS.constructPath) return;
        const mm = (ol.argsArray[i] as unknown[])[2] as ArrayLike<number> | undefined;
        if (!mm || mm.length !== 4) return;
        const w = Math.abs(mm[2]! - mm[0]!); const h = Math.abs(mm[3]! - mm[1]!);
        if (w >= 20 && h >= 20) area += w * h;
      });
      out.push({ text: { page: p, width: vp.width, height: vp.height, items }, graphicsAreaFraction: Math.min(1, area / (vp.width * vp.height)) });
    }
  } finally { await task.destroy(); }
  return out;
}

/** The product's evidence, classes and plan for one fixture under the given thresholds. */
export async function analyse(fx: Fx, cfg: RemovalThresholds): Promise<{ classes: PageClass[]; plan: RemovalPlan }> {
  const bytes = bytesOf(fx);
  const [pages, drawn, blank] = [await pagesOf(bytes), await pageImages(bytes), await blankPages(bytes)];
  const hasText = pages.some((p) => p.text.items.length > 0);
  const evidence = pages.map((p, i) => evidenceOf({ text: p.text as never, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: paintsPicture(drawn.ok ? drawn.pages[i] : null), provablyBlank: blank.ok && blank.blank[i] === true }));
  const classes = classifyPages(evidence, cfg);
  return { classes, plan: planRemoval(classes, cfg) };
}
