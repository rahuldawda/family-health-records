// STORY-007 AC5: a page on which the PARSER finds at least one lab-value candidate is kept, whatever its classification. The classifier's own line test is narrower than the parser for a result that is a range
// ("12-14"), a number with no leading zero (".5"), a word ("Few") or a count per field ("10-12 /hpf"), so it has to count the parser's rows too. Synthetic lines only.
import { describe, expect, it } from 'vitest';
import { candidatesOf, classifyPages, evidenceOf, parseRemovalThresholds } from '../src/extraction/classify.ts';
import { parsePage } from '../src/extraction/parse.ts';
import { planRemoval } from '../src/extraction/removal.ts';

/** Every threshold set, so that only the candidate rule can keep a page. */
const cfg = parseRemovalThresholds({ removal: { blankInkMax: 0.5, blankTextItemsMax: 200, graphAreaMin: 0.001, graphTextItemsMax: 400, minSignals: 1, maxRemovedFraction: 0.9, removalRateTarget: 0 } });
const page = (lines: string[][], n = 1) => ({ page: n, width: 595, height: 842, images: [], items: lines.flatMap((l, r) => l.map((t, c) => ({ text: t, x: 40 + c * 130, y: 60 + r * 20, w: t.length * 5, h: 10 }))) });
const HEADER = ['Test Name', 'Result', 'Unit', 'Reference Range'];

describe('STORY-007 AC5 a page where the parser finds a value is never removed', () => {
  const rows: string[][] = [
    ['Haemoglobin', '12-14', 'g/dL'], ['TSH', '.5', 'g/dL', '12 - 16'], ['Urine Protein', 'Few'], ['HbA1c', '10-12 /hpf'], ['Blood Group', '10-12 /hpf', 'g/dL'],
  ];
  for (const row of rows) {
    for (const header of [true, false]) {
      it(`STORY-007 AC5 ${row.join(' | ')}, ${header ? 'under a table header' : 'with no header (a table going on from the page before)'}: a candidate, and the page is kept`, () => {
        const p = page([...(header ? [HEADER] : []), row], 2);
        expect(parsePage(p).length).toBeGreaterThan(0);
        expect(candidatesOf(p)).toBeGreaterThanOrEqual(parsePage(p).length);
        const evidence = [page([['Haemoglobin', '13.5', 'g/dL']]), p].map((text) => evidenceOf({ text, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok', pictures: false }));
        const classes = classifyPages(evidence, cfg);
        expect(classes[1]!.kind).toBe('values');
        expect(planRemoval(classes, cfg).remove).toEqual([]);
      });
    }
  }
});
