// STORY-134, Android: the ways to the page that checks a report and to "Add a missing value", and back. The hosts run with made-up state; the screens they lead to have their own tests.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const h = vi.hoisted(() => ({ state: {} as Record<string, unknown>, target: {} as { personId: string | null; documentId: string | null }, role: 'owner' as string | null, may: true, held: null as string | null, starts: [] as unknown[], loads: 0, loadedWith: undefined as unknown, read: [] as unknown[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Modal: 'Modal', Text: 'Text', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({}), BackButton: 'BackButton', Banner: 'Banner', Body: 'Body', Button: 'Button', Title: 'Title', Screen: (p: { header?: unknown; children?: unknown }) => [p.header, p.children] }));
vi.mock('../src/FullScreen.tsx', () => ({ FullScreen: (p: { children: unknown }) => p.children }));
vi.mock('../src/review/check/CheckHost.tsx', () => ({ CheckHost: 'CheckHost' }));
vi.mock('../src/review/check/MissingValue.tsx', () => ({ MissingValue: 'MissingValue' }));
vi.mock('../src/review/check/held.ts', () => ({ heldReport: () => h.held }));
vi.mock('../src/review/CheckValue.tsx', () => ({ CheckValue: 'CheckValue' }));
vi.mock('../src/review/UnreadableRow.tsx', () => ({ UnreadableRow: 'UnreadableRow' }));
vi.mock('../src/review/ReportChecked.tsx', () => ({ ReportChecked: 'ReportChecked' }));
vi.mock('../src/review/ValuesToCheck.tsx', () => ({ ValuesToCheck: 'ValuesToCheck' }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => h.may, reviewTarget: () => h.target, useReviewAccess: () => h.role }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => h.read.shift() ?? { ok: false, code: 'offline' } } }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [{ id: 'p1', name: 'Asha' }] }) }));
vi.mock('../src/review/useReview.ts', () => ({ useReviewStore: () => STORE, useReviewState: () => h.state }));
const STORE = { load: async (_who: string, how?: unknown) => { h.loads++; h.loadedWith = how; }, retry: async () => {}, start: (id: unknown) => { h.starts.push(id); h.state = { ...h.state, view: 'check', currentId: 'v1', visit: [{ id: 'v1', documentId: id }] }; }, back: async () => { h.state = { ...h.state, view: 'list', currentId: null }; }, held: () => false, leave: async () => {} };
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), choosablePeople: (p: unknown) => p }));

const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
const { AddValueHost } = await import('../src/reports/AddValueHost.tsx');
let tree: (Node | string)[] = [];
const find = (type: string): Node | undefined => { const go = (ns: (Node | string)[]): Node | undefined => { for (const n of ns) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = go(n.children); if (f) return f; } return undefined; }; return go(tree); };
const shown = () => ['CheckHost', 'ValuesToCheck', 'CheckValue'].filter((t) => find(t));
const closed = vi.fn(); const opened = vi.fn(); const token = async () => 'tok'; const family = {} as never; const back = { current: null };
const draw = async (resume = false) => { tree = await renderSettled(<ReviewHost choice={{} as never} token={token} online family={family} footer={null} onScreen={() => {}} onSeeTrends={() => {}} onClose={closed} onOpenReport={opened} backRef={back} resume={resume} />); };
const reports = (...ids: string[]) => ({ reports: ids.map((documentId) => ({ documentId })) });
beforeEach(() => { resetRender(); vi.clearAllMocks(); Object.assign(h, { state: { status: 'ready', personId: 'p1', view: 'list', currentId: null, visit: [], rest: null, snackbar: null, docDates: {}, queue: reports('d1') }, target: { personId: 'p1', documentId: null }, role: 'owner', may: true, held: null, starts: [], loads: 0, read: [] }); });

describe('STORY-134 (STORY-127 AC1) where "Check them" leads', () => {
  it('STORY-134 one report waits, or a report was named: its page at once', async () => {
    await draw(); expect(shown()).toEqual(['CheckHost']); expect(find('CheckHost')!.props.documentId).toBe('d1');
    resetRender(); h.state = { ...h.state, queue: reports('d1', 'd2') }; h.target = { personId: 'p1', documentId: 'd2' }; await draw(); expect(find('CheckHost')!.props.documentId).toBe('d2');
  });
  it('STORY-134 several reports wait: the list first, then the page of the one pressed; Back goes to the list, which is read again', async () => {
    h.state = { ...h.state, queue: reports('d1', 'd2') }; await draw(); expect(shown()).toEqual(['ValuesToCheck']);
    (find('ValuesToCheck')!.props.onReport as (id: string) => void)('d2'); await draw(); expect(find('CheckHost')!.props.documentId).toBe('d2');
    const loads = h.loads; (find('CheckHost')!.props.onClose as () => void)(); await draw(); expect(shown()).toEqual(['ValuesToCheck']); expect(h.loads).toBe(loads + 1); expect(closed).not.toHaveBeenCalled();
  });
  it('STORY-134 STORY-014 AC-3 back at the list the same visit goes on: what was skipped stays skipped', async () => {
    h.state = { ...h.state, queue: reports('d1', 'd2') }; await draw(); expect(h.loadedWith).toBeUndefined();
    (find('ValuesToCheck')!.props.onReport as (id: string) => void)('d2'); await draw(); (find('CheckHost')!.props.onClose as () => void)(); await draw();
    expect(h.loadedWith).toEqual({ keepSkipped: true });
  });
  it('STORY-134 who may not answer for this person gets the list, and no page to answer on', async () => { h.may = false; await draw(); expect(shown()).toEqual(['ValuesToCheck']); expect(find('ValuesToCheck')!.props.onReport).toBeUndefined(); });
  it('STORY-134 "Check one at a time" shows one value at a time, and Back from there is the page again', async () => {
    await draw(); (find('CheckHost')!.props.onOneByOne as () => void)(); await draw();
    expect(h.starts).toEqual(['d1']); expect(shown()).toEqual(['CheckValue']);
    (find('CheckValue')!.props.onBack as () => void)(); await draw(); expect(shown()).toEqual(['CheckHost']);
  });
  it('STORY-134 "See the report" opens that report; after the app lock the page that was open comes back', async () => {
    await draw(); (find('CheckHost')!.props.onReport as () => void)(); expect(opened).toHaveBeenCalledWith('d1');
    resetRender(); h.held = 'd7'; h.state = { ...h.state, queue: reports('d1', 'd7') }; await draw(); expect(find('CheckHost')!.props.documentId).toBe('d7');
  });
});

describe('STORY-134 (STORY-127 AC10) "Add a missing value" from the report', () => {
  it('STORY-134 the values of the report are read first; a failed read says so and can be tried again; after a save a failed second read keeps the form', async () => {
    const added = vi.fn(); const pictures = {} as never;
    const show = async () => { tree = await renderSettled(<AddValueHost documentId="d1" personId="p1" pages={2} pictures={pictures} token={token} online onBack={closed} onAdded={added} />); };
    await show(); expect(byTestId(tree, 'missing-error')).not.toBeNull();
    h.read = [{ ok: true, values: [{ id: 'v1' } as ReviewValue] }]; (byTestId(tree, 'missing-retry')!.props.onPress as () => void)(); await show();
    expect(find('MissingValue')!.props).toMatchObject({ documentId: 'd1', pages: 2, personId: 'p1', values: [{ id: 'v1' }] });
    (find('MissingValue')!.props.onSaved as () => void)(); await show(); expect(added).toHaveBeenCalledTimes(1); expect(find('MissingValue')).toBeDefined();
  });
});
