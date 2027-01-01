// STORY-133 (docs/design/look/components.md section 5 rule 5): the values of one report in the order of the paper. Made-up values.
import { describe, expect, it } from 'vitest';
import { listReportValues, reportValueGroups } from '../src/index.ts';

const v = (id: string, markerCode: string | null, pageNo: number, y: number, o: Record<string, unknown> = {}) => ({
  id, documentId: 'd', profileId: 'p', pageNo, bbox: [0.1, y, 0.8, 0.02], rawText: id, markerCode, valueOriginal: '90', unitOriginal: 'mg/dL', valueNormalised: 90, unitNormalised: 'mg/dL',
  refLow: 70, refHigh: 100, refRangeText: '70 - 100', flag: null, status: 'confirmed', ...o,
});
describe('STORY-133 one report in the order of the paper', () => {
  it('STORY-133 AC14 groups stand where their first value stands, rows by page and from the top; High, Low and waiting ones are not moved', () => {
    const groups = reportValueGroups(listReportValues([
      v('ldl', 'LDL_C', 2, 0.2, { valueOriginal: '400' }), v('hct', 'HCT', 1, 0.4, { status: 'pending' }), v('hgb', 'HGB', 1, 0.3), v('glu', 'GLU_FASTING', 1, 0.6, { valueOriginal: '300' }), v('wbc', 'WBC', 1, 0.5), v('own', null, 2, 0.1),
    ] as never));
    expect(groups.map((g) => [g.key, g.values.map((x) => x.id)])).toEqual([['bloodCount', ['hgb', 'hct', 'wbc']], ['sugar', ['glu']], ['other', ['own']], ['cholesterol', ['ldl']]]);
  });
  it('STORY-133 AC14 a rejected value is not there, and no value gives no group', () => {
    expect(reportValueGroups(listReportValues([v('x', 'HGB', 1, 0.3, { status: 'rejected' })] as never))).toEqual([]);
  });
});
