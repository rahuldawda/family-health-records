// STORY-123 (asked for by the qa-lead, 1 Jan 2027): a row whose name the dictionary does not know stays unknown on the Android text path and on the web's. The row is made up, so a growing dictionary
// does not learn it: urine epithelial cells, the example of before, are a known test now.
import { describe, expect, it } from 'vitest';
import { extractValues } from '@fhr/core';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';

const row = (name: string): [string, number, number][] => [['BIOCHEMISTRY', 40, 93], [name, 40, 133], ['12.5', 250, 133], ['mg/dL', 320, 133], ['10.0 - 20.0', 420, 133]];
/** The same cells as the phone's characters and as the web's text items. */
const paths = (cells: [string, number, number][]) => [
  groupPdfiumChars(cells.flatMap(([text, x, y]) => [...text].map((c, i) => ({ c, left: x + i * 5, right: x + i * 5 + 4.5, bottom: 842 - y - 9, top: 842 - y }))), 842),
  cells.map(([text, x, y]) => ({ text, x, y, w: text.length * 5, h: 9 })),
];
const read = (items: ReturnType<typeof paths>[number]) => extractValues([{ page: 1, width: 595, height: 842, items, images: [] }], { source: 'digital', thresholds: { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': 0, ocr: 0 } } });

describe('STORY-123 a row the dictionary does not know', () => {
  it('STORY-123 stays unmapped on both paths: no marker, no LOINC, no converted number, not chartable, and it goes to review', () => {
    for (const items of paths(row('Quantum Flux Level'))) {
      const rows = read(items);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ raw_name: 'Quantum Flux Level', marker_code: null, loinc: null, value: 12.5, value_normalised: null, chart_eligible: false, review: true, verification_status: 'pending' });
    }
  });

  it('STORY-123 the same row under a known name is read as that test on both paths, so the one above can fail', () => {
    for (const items of paths(row('Triglycerides'))) expect(read(items)).toMatchObject([{ marker_code: 'TG', value: 12.5 }]);
  });
});
