// STORY-114 AC6, web: the values of a report after a correction. The real host, list, core store and mark rule run together; the sheet is replaced. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ value: '48', list: 'ok' as 'ok' | 'fail' | 'hold', held: [] as (() => void)[], corrected: new Set<string>(), marksFail: false }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/corrections/ValueSheet.tsx', () => ({ ValueSheet: 'value-sheet' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'i', StatusChip: (p: { kind: string }) => <i data-testid={`chip-${p.kind}`} /> }));
vi.mock('../src/RangeLine.tsx', () => ({ RangeLine: 'i' }));
vi.mock('../src/reports/hooks.ts', () => ({ useMinWidth: () => false }));
vi.mock('../src/reports/visit.ts', () => ({ takeValueFocus: () => null }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => { if (world.marksFail) throw new Error('corrected_ids_not_read'); return world.corrected; } } }));
const value = (): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'HDL', markerCode: 'HDL_C', valueOriginal: world.value, unitOriginal: 'mg/dL', valueNormalised: Number(world.value), unitNormalised: 'mg/dL', refRangeText: null, refLow: 40, refHigh: null, flag: null, origin: 'parser', status: 'confirmed' });
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => {
  if (world.list === 'hold') await new Promise<void>((done) => { world.held.push(done); });
  return world.list === 'fail' ? { ok: false } : { ok: true, values: [value()] };
} } }));
// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 1000 ? 0 : ms));
vi.stubGlobal('CSS', { escape: (s: string) => s });
let entries: unknown[] = [null];
const pops = new Set<() => void>();
vi.stubGlobal('history', { get state() { return entries.at(-1); }, pushState: (s: unknown) => { entries.push(s); }, back: () => { entries.pop(); for (const f of [...pops]) f(); } });
vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => pops.add(f), removeEventListener: (_: string, f: () => void) => pops.delete(f) });
vi.stubGlobal('location', { pathname: '/reports/d-1', search: '' });
let tree: (Node | string)[] = [];
const focused: string[] = [];
/** Only what is drawn now can be found, as in a browser. */
const doc = { activeElement: null as unknown, querySelector: (q: string) => { const id = /data-testid="([^"]+)"/.exec(q)?.[1] ?? ''; if (!byTestId(tree, id)) return null; const el = { focus: () => { focused.push(id); doc.activeElement = el; } }; return el; } };
vi.stubGlobal('document', doc);

const { ReportValuesHost } = await import('../src/reports/ReportValuesHost.tsx');
const token = async () => 'token';
const draw = async () => { for (let i = 0; i < 6; i++) tree = await renderSettled(<ReportValuesHost documentId="d-1" token={token} line={null} date="14 Jun 2026" inTrash={false} online calm={false} onSee={() => {}} mayChange personName="Asha" />); };
const has = (id: string) => byTestId(tree, id) !== null;
const number = () => { const n = byTestId(tree, 'report-value-value-v-1'); return n ? textOf(n.children) : null; };
const find = (type: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
const press = async (id: string) => { (byTestId(tree, id)!.props.onClick as () => void)(); await draw(); };
const closeSheet = async () => { (find('value-sheet')!.props.onClose as () => void)(); await draw(); };
async function correctTo38(list: 'ok' | 'fail' | 'hold') {
  await draw();
  expect(number()).toContain('48');
  await press('report-value-change-v-1');
  Object.assign(world, { value: '38', corrected: new Set(['v-1']), marksFail: true, list });
  (find('value-sheet')!.props.onSaved as (id: string) => void)('v-1'); await draw();
}
beforeEach(() => { resetRender(); entries = [null]; pops.clear(); focused.length = 0; tree = []; Object.assign(world, { value: '48', list: 'ok', held: [], corrected: new Set(), marksFail: false }); });

describe('STORY-114 AC6 the values of a report after a saved correction (web)', () => {
  it('STORY-114 the new number carries "Corrected", also when the marks cannot be read again', async () => {
    await correctTo38('ok');
    expect(number()).toContain('38');
    expect(has('chip-corrected')).toBe(true);
    await closeSheet();
    expect(focused).toEqual(['report-value-change-v-1']);
  });
  it('STORY-114 the sheet is closed before the new number is there: "Loading" under the heading, never the old number', async () => {
    await correctTo38('hold');
    expect(has('chip-corrected')).toBe(false); // the old number under the sheet never gets the mark
    await closeSheet();
    expect(has('report-values-loading')).toBe(true);
    expect(number()).toBeNull();
    world.held.splice(0).forEach((go) => go()); await draw();
    expect(number()).toContain('38');
    expect(has('chip-corrected')).toBe(true);
  });
  it('STORY-114 the new values cannot be read: the heading stays and says so, "Try again" keeps the focus on the heading and brings 38 with its mark', async () => {
    await correctTo38('fail');
    await closeSheet();
    expect(number()).toBeNull();
    expect(has('report-values-title')).toBe(true);
    expect(has('report-values-error')).toBe(true);
    expect(focused.at(-1)).toBe('report-values-title');
    focused.length = 0; world.list = 'hold'; await press('report-values-retry');
    expect(focused).toEqual(['report-values-title']);
    expect(has('report-values-title')).toBe(true);
    expect(has('report-values-loading')).toBe(true);
    world.list = 'ok'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(number()).toContain('38');
    expect(has('chip-corrected')).toBe(true);
  });
});
