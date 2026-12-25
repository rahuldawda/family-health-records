// STORY-117: materials that are not blood (bile, gastric juice, vitreous and the short forms) make a file wait; words that are also in ordinary comments do so only when a line is nothing else.
// Real PDFs made here (pdf-lib), read by PDF.js, with the auto-accept switch ON. Synthetic strings only.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import words from '../src/extraction/specimen-words.json' with { type: 'json' };
import { namesAnotherMaterial } from '../src/extraction/known-context.ts';
import { otherSpecimens } from '../src/extraction/matching.ts';
import { parseThresholds } from '../src/extraction/route.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { textLayer } from './golden/harness.ts';

const ON = parseThresholds({ ...raw, autoAcceptOn: true });
const X = [40, 260, 340, 420];
const dir = mkdtempSync(join(tmpdir(), 'fhr-material-'));
let files = 0;
/** A plain blood report with `after` printed well below its table; the markers accepted without a check. */
async function accepted(after: string[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([600, 800]);
  const lines: (string | string[])[] = ['Patient Name: Alpha Synthetic', 'Collected: 12-01-2026', ['Test', 'Result', 'Unit', 'Reference Range'], ['Sodium', '140', 'mmol/L', '136 - 145']];
  const put = (text: string, x: number, y: number) => page.drawText(text, { x, y: 800 - y, size: 10, font });
  lines.forEach((l, i) => (Array.isArray(l) ? l : [l]).forEach((c, j) => put(c, X[j]!, 30 + 24 * i)));
  after.forEach((l, i) => put(l, X[0]!, 200 + 24 * i));
  const path = join(dir, `${files++}.pdf`);
  writeFileSync(path, await doc.save());
  const layouts = (await textLayer({ pdf: path } as never)).map((p) => ({ ...p, images: [], invisibleText: false }));
  const values = (await readLayouts({ pages: layouts }, ON))?.values ?? [];
  expect(values.length, 'the row is read').toBe(1);
  return values.filter((v) => v.verification_status === 'auto_accepted').map((v) => v.marker_code);
}

const ANYWHERE = ['midstream', 'mid stream', 'clean catch', 'ascitis', 'asitic', 'peritonial', 'sinovial', 'vitreous', 'aqueous humour', 'aqueous humor', 'bronchial washing', 'bronchial washings', 'effluent', 'vomitus', 'meconium', 'colostrum'];
const FORMS = ['Bile', 'BILE', 'Bile Juice', 'Gastric Juice', 'Gastric contents', 'Vitreous', 'Vitreous Fluid', 'MSU', 'M.S.U.', 'BAL', 'BAL Fluid', 'C.S.F.', 'Motion', 'Sputam', 'Pus', 'Sweat', 'Bone Marrow'];

describe('STORY-117 materials that are not blood', () => {
  it('STORY-117 the control: the report with ordinary comments is accepted', async () => {
    expect(await accepted([
      'Interpretation:',
      'Sodium may be low with vomiting, sweating or loss of gastric juice.',
      'Raised bilirubin is seen when bile flow is blocked (biliary obstruction).',
      'A peripheral smear or bone marrow examination may be advised by your doctor.',
      'Kidney stone analysis, if available, may help. Correlate clinically.',
    ])).toEqual(['NA']);
  });

  it.each([...ANYWHERE, ...words.aloneWords])('STORY-117 "%s" alone on a line makes the file wait', async (word) => {
    expect(namesAnotherMaterial([word])).toBe(true);
    expect(await accepted([word])).toEqual([]);
  });

  it.each(FORMS)('STORY-117 the printed form "%s" makes the file wait', async (line) => {
    expect(await accepted([line])).toEqual([]);
  });

  it.each(ANYWHERE)('STORY-117 "%s" in a heading names another specimen', (word) => {
    expect(otherSpecimens(`${word.toUpperCase()} ANALYSIS`)).not.toEqual([]);
  });

  it.each(words.aloneWords)('STORY-117 "%s" inside a sentence names no specimen', (word) => {
    const sentence = `Values can change with ${word} and should be read by a doctor.`;
    expect(namesAnotherMaterial([sentence])).toBe(false);
    expect(otherSpecimens(sentence)).toEqual([]);
  });
});
