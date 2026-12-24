// STORY-114 AC1, AC6, AC8, Android: "Correct" on a value in a report's list. The real host, list, core store and role rule run together. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ role: 'owner', own: 'p-1', values: [] as unknown[], corrected: new Set<string>(), reads: 0 }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: {}, heading: {} }), Body: 'Text', Button: 'Pressable' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/reports/Pill.tsx', () => ({ Pill: 'View' }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: 'CorrectionSheet' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => world.corrected } }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => { world.reads++; return { ok: true, values: world.values }; } } }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: world.role, people: [{ id: world.own, isYou: true }] }) }));

const { ReportValuesHost } = await import('../src/reports/ReportValuesHost.tsx');
const { clearReviewAccess } = await import('../src/review/access.ts');

const value = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', ...o });
const family = { loadFamilyRows: async () => ({ ok: true }) } as never;
const token = async () => 'token';
let tree: (Node | string)[] = [];
let online = true;
let inTrash = false;
const draw = async () => {
  tree = await renderSettled(<ReportValuesHost documentId="d-1" api={family} personId="p-1" personName="Asha" token={token} online={online} line={null} date="14 Jun 2026" inTrash={inTrash} onSee={() => {}} />);
};
const has = (id: string) => byTestId(tree, id) !== null;
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const sheet = (): Node | null => { const find = (l: (Node | string)[]): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === 'CorrectionSheet') return n; const f = find(n.children); if (f) return f; } return null; }; return find(tree); };
const press = async (id: string) => { (el(id).props.onPress as () => void)(); await draw(); };

beforeEach(() => {
  resetRender(); clearReviewAccess(); world.role = 'owner'; world.own = 'p-1'; world.corrected = new Set(); world.reads = 0; online = true; inTrash = false;
  world.values = [value(), value({ id: 'v-2', status: 'pending', markerCode: 'HDL_C' }), value({ id: 'v-3', markerCode: 'CHOL_TOTAL', valueOriginal: '< 5', valueNormalised: null, unitNormalised: null })];
});

describe('STORY-114 AC1, AC8 who has "Correct" in a report\'s list (Android)', () => {
  it.each([['owner', 'p-9', true], ['caregiver', 'p-9', true], ['member', 'p-1', true], ['member', 'p-9', false], ['viewer', 'p-1', false]])('STORY-114 %s whose own person is %s: %s', async (role, own, may) => {
    world.role = role; world.own = own;
    await draw();
    expect(has('report-value-change-v-1')).toBe(may);
    expect(has('report-value-change-v-3')).toBe(may);
    expect(has('report-value-change-v-2')).toBe(false); // still to check: "Values to check"
  });
  it('STORY-114 it is spoken with the test, value and date, a sign in words; offline it is off with the reason', async () => {
    await draw();
    expect(el('report-value-change-v-1').props.spoken).toBe('changes.correctLabel LDL cholesterol 142 mg/dL 14 Jun 2026');
    expect(String(el('report-value-change-v-3').props.spoken)).toContain('trends.words.under 5 mg/dL');
    online = false; await draw();
    expect(el('report-value-change-v-1').props.disabled).toBe(true);
    expect(textOf(el('report-values').children)).toContain('changes.offline');
  });
  it('STORY-114 AC11 the report is deleted: the value can still be corrected', async () => {
    inTrash = true; await draw();
    expect(has('report-value-change-v-1')).toBe(true);
  });
  it('STORY-114 AC6 it opens the sheet on that value; after a save the list is read again with the new value and "Corrected"', async () => {
    await draw();
    expect(sheet()).toBeNull();
    await press('report-value-change-v-1');
    expect(sheet()!.props.valueId).toBe('v-1');
    expect(sheet()!.props.personName).toBe('Asha');
    world.values = [value({ valueOriginal: '87' })]; world.corrected = new Set(['v-1']);
    (sheet()!.props.onSaved as () => void)(); await draw();
    expect(world.reads).toBe(2);
    expect(textOf(el('report-value-value-v-1').children)).toContain('87');
    expect(has('report-value-corrected-v-1')).toBe(true);
    (sheet()!.props.onClose as () => void)(); await draw();
    expect(sheet()).toBeNull();
  });
  it('STORY-114 AC8 the server says the role changed: the buttons go', async () => {
    await draw(); await press('report-value-change-v-1');
    (sheet()!.props.onRefused as () => void)(); await draw();
    expect(has('report-value-change-v-1')).toBe(false);
  });
});

describe('STORY-114 the two buttons of a row look alike (CORRECTIONS section 1, Android)', () => {
  it('STORY-114 "See on report" is outlined, as "Correct" under it', async () => {
    await draw();
    expect(el('report-value-see-v-1').props.kind).toBe('outlined');
  });
});
