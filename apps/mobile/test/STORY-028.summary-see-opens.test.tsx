// STORY-028 AC-8 (Android): pressing "See on report" on a Home card opens the source page of the value that card shows, and closing it leaves Home. Synthetic values only.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { buildSummary, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled } from './helpers/mini-render.ts';

vi.mock('react', async (load) => { const hooks = (await import('./helpers/mini-render.ts')).hooks; return { ...(await load<typeof import('react')>()), ...hooks, useLayoutEffect: hooks.useEffect }; });
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'view', Text: 'text', Pressable: 'pressable', AccessibilityInfo: {}, findNodeHandle: () => null }));
vi.mock('../src/kit.tsx', () => ({ Heading: 'text', Sheet: 'view', useScale: () => ({}), Button: 'button', useColors: () => ({}) }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'range', StatusChip: 'chip' }));
vi.mock('../src/summary/Glyph.tsx', () => ({ SummaryGlyph: 'glyph' }));
vi.mock('../src/home/home-scroll.ts', () => ({ scrollHomeTo: () => {} }));
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

const row: ChartRow = { id: 'v1', profile_id: 'p1', document_id: 'd1', page_no: 2, marker_code: 'LDL_C', value_normalised: 160, unit_normalised: 'mg/dL', value_original: '160', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };
const view = { kind: 'content' as const, summary: buildSummary([row], { keyMarkers: ['LDL_C'], caps: { out: 5, latest: 6 } }) };

// Calm's card has the button; in Standard it is on the test's own page (STORY-132), covered by the trend tests
describe('STORY-028 AC-8 the source page is one tap away (Android)', () => {
  it('STORY-028 AC-8 See on report opens the page of that value; closing it leaves the card as it was', async () => {
    const asked: { source: unknown; close: () => void }[] = [];
    const root = <SummaryRegion view={view} look="calm" page={(source, o) => { asked.push({ source, close: o.close }); return <b data-testid="opened" />; }} />;
    let tree = await renderSettled(root);
    expect(byTestId(tree, 'opened')).toBeNull();
    (byTestId(tree, 'summary-see-LDL_C')!.props.onPress as () => void)();
    tree = await renderSettled(root);
    expect(byTestId(tree, 'opened')).not.toBeNull();
    expect(asked[asked.length - 1]!.source).toEqual({ valueId: 'v1', documentId: 'd1', pageNo: 2 });
    asked[asked.length - 1]!.close();
    tree = await renderSettled(root);
    expect(byTestId(tree, 'opened')).toBeNull();
    expect(byTestId(tree, 'summary-see-LDL_C')).not.toBeNull();
  });

  it('STORY-028 AC-8 the app gives Home the report page', () => {
    const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/const summaryPage: SummaryPage = \(source, o\) => <SeeOnReport documentId=\{source\.documentId\}/);
    expect(app).toMatch(/<SummaryProvider [^>]*page=\{summaryPage\}/);
  });
});
