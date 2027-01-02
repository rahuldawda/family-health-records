// STORY-073 STORY-132 (Android): words beside an icon, a mark or a sign take the room that is left and wrap. Without `flexShrink` they keep the width of the whole row and stand past its end, by the width of the icon.
// The rows are those that ran out of their box in Calm at 320 and text at 200%, found over the previews of all screens.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const win = vi.hoisted(() => ({ width: 320, height: 640, scale: 1, fontScale: 2 }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, memo: (c: unknown) => c }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const own: Record<string, unknown> = {
    View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', Image: 'Image', useWindowDimensions: () => win,
    AccessibilityInfo: { isScreenReaderEnabled: async () => false, announceForAccessibility: () => {}, setAccessibilityFocus: () => {}, addEventListener: () => ({ remove: () => {} }) },
    BackHandler: { addEventListener: () => ({ remove: () => {} }) },
  };
  return new Proxy(stub, { get: (t, k: string) => own[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path', Rect: 'Rect', Circle: 'Circle', G: 'G', Line: 'Line', Defs: 'Defs', Pattern: 'Pattern', ClipPath: 'ClipPath' }));
vi.mock('../src/review/check/StripPicture.tsx', () => ({ StripPicture: () => null }));
const i18n = createI18n({ locale: 'en-IN' });
const { Button, ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
const { EmergencySlot } = await import('../src/home/EmergencySlot.tsx');
const { ReportRow } = await import('../src/reports/ReportRow.tsx');
const { CheckRow } = await import('../src/review/check/CheckRow.tsx');
const { layoutOf } = await import('../src/review/check/layout.ts');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const no = () => {};
const card = { ...emptyCard(), bloodGroup: 'B+' as const, contact: { name: 'Ravi Synthetic', relationship: 'son', phone: '+91 00000 12345', told: true } };
const value = { id: 'v', documentId: 'd', profileId: 'p', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.12], rawText: 'X', markerCode: null, printedName: 'Synthetic test', printedHeading: null, printedSample: 'blood', waitReason: 'name_unknown', version: 1, valueOriginal: '5', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' };
const report = { id: 'r', typeKey: 'lab_report', profileId: 'p', documentDate: '2026-12-12', lab: 'Sample Path Labs', doctor: null, handwritten: true, counts: { out: 6, outHigh: 4, outLow: 2, waiting: 3 } };

const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
/** The parts on the way down to the words, the Text last. */
const wayTo = (list: (Node | string)[], words: string, way: Node[] = []): Node[] | null => {
  for (const n of list) {
    if (typeof n === 'string') continue;
    const at = [...way, n];
    if (n.type === 'Text' && textOf([n]).replace(/\s+/g, ' ').trim() === words) return at;
    const down = wayTo(n.children, words, at); if (down) return down;
  }
  return null;
};

beforeEach(() => { resetRender(); });
describe('STORY-073 STORY-132 words beside an icon stay in their box at large text in Calm', () => {
  it.each<[string, string, () => ReactElement]>([
    ['Home with only waiting values', '12 values to check', () => <SummaryRegion view={{ kind: 'waiting', count: 12 }} look="calm" online />],
    ['Home without a connection', 'Needs a connection', () => <SummaryRegion view={{ kind: 'offline' }} look="calm" online={false} />],
    ['"Add a report" on Home', 'Add a report', () => <AddReportFab canAdd look="calm" onOpen={no} />],
    ['the emergency card on the disclaimer step', 'Emergency card', () => <EmergencySlot look="calm" testId="disclaimer-emergency" onOpen={no} />],
    ['a report with results out of range', '6 out of range', () => <ReportRow r={report as never} person={null} showPerson={false} canCheck onOpen={no} />],
    ['a handwritten report', 'Handwritten', () => <ReportRow r={report as never} person={null} showPerson={false} canCheck onOpen={no} />],
    ['the tick of a row on the check page', 'Keep this name', () => <CheckRow value={value as never} group="newTests" tick form={undefined} ticked={false} gone={false} locked={false} strip={undefined} width={288} layout={layoutOf(true, 2)} labels={false} act={{ tick: no, undo: no, fix: no, page: no, retry: no, place: no }} />],
    ['the call on the emergency card', 'Call Ravi Synthetic', () => <EmergencyCardView name="Asha Synthetic" age={70} born={null} look="calm" entry="list" card={card} updatedAt="2026-12-12" status="online" canEdit canDial onCall={no} onEdit={no} onRetry={no} onCopyRetry={no} onBack={no} />],
    ['"I have told them" on the form of the card', 'I have told them', () => <EditEmergencyCard calm card={card} draft={card} canEdit editing online status="idle" onAdd={no} onEdit={no} onChange={no} onSave={no} onCancel={no} />],
    ['a button with a sign, in Your privacy', 'Export the family\'s records', () => <Button kind="outlined" icon="i" label={i18n.t('privacy.exportFamily')} onPress={no} />],
  ])('STORY-073 STORY-132 %s', async (_name, words, screen) => {
    const tree = await renderSettled(<LookSizes calm><ScaleProvider scale="calm">{screen()}</ScaleProvider></LookSizes>);
    const way = wayTo(tree, words); expect(way, words).not.toBeNull();
    // the nearest row with something beside the words, and the part of it that holds the words
    const row = way!.findLastIndex((n, i) => i < way!.length - 1 && flat(n.props.style).flexDirection === 'row' && n.children.length > 1); expect(row).toBeGreaterThanOrEqual(0);
    const part = flat(way![row + 1]!.props.style); expect(part.flexShrink ?? part.flex).toBe(1);
  });
});
