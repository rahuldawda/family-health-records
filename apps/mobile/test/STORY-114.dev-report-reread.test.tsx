// STORY-114 AC6, Android: the values of a report after a correction. The real host, list, core store and mark rule run together; the sheet is replaced. Made-up values only.
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ value: '48', list: 'ok' as 'ok' | 'fail' | 'hold', held: [] as (() => void)[], corrected: new Set<string>(), marksFail: false, nodes: [] as string[], focused: [] as string[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ 
  View: 'View',
  // a text that can take TalkBack's focus says who it is
  Text: (p: { ref?: { current: unknown }; testID?: string; children?: unknown }) => {
    if (p.ref) { const me = p.testID ?? `words:${String(p.children)}`; if (!world.nodes.includes(me)) world.nodes.push(me); p.ref.current = me; }
    return createElement('Text', { ...p, ref: undefined } as never);
  },
  findNodeHandle: (n: unknown) => world.nodes.indexOf(n as string) + 1, AccessibilityInfo: { setAccessibilityFocus: (h: number) => { world.focused.push(world.nodes[h - 1]!); } } }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: {}, heading: {} }), Body: 'Text', Button: 'Pressable' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/RangeLine.tsx', () => ({ RangeLine: 'View' }));
vi.mock('../src/reports/Pill.tsx', () => ({ Pill: 'View' }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: 'CorrectionSheet' }));
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => true, useReviewAccess: () => 'owner' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => { if (world.marksFail) throw new Error('corrected_ids_not_read'); return world.corrected; } } }));
const value = (): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'HDL', markerCode: 'HDL_C', valueOriginal: world.value, unitOriginal: 'mg/dL', valueNormalised: Number(world.value), unitNormalised: 'mg/dL', refRangeText: null, refLow: 40, refHigh: null, flag: null, origin: 'parser', status: 'confirmed' });
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => {
  if (world.list === 'hold') await new Promise<void>((done) => { world.held.push(done); });
  return world.list === 'fail' ? { ok: false } : { ok: true, values: [value()] };
} } }));
// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 100 ? 0 : ms));

const { ReportValuesHost } = await import('../src/reports/ReportValuesHost.tsx');
const api = {} as never;
const token = async () => 'token';
let tree: (Node | string)[] = [];
const draw = async () => { for (let i = 0; i < 6; i++) tree = await renderSettled(<ReportValuesHost documentId="d-1" api={api} personId="p-1" personName="Asha" token={token} online line={null} date="14 Jun 2026" inTrash={false} onSee={() => {}} />); await new Promise((done) => real(done, 5)); };
const has = (id: string) => byTestId(tree, id) !== null;
const number = () => { const n = byTestId(tree, 'report-value-value-v-1'); return n ? textOf(n.children) : null; };
const sheet = (l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === 'CorrectionSheet') return n; const f = sheet(n.children); if (f) return f; } return null; };
const press = async (id: string) => { (byTestId(tree, id)!.props.onPress as () => void)(); await draw(); };
const closeSheet = async () => { (sheet()!.props.onClose as () => void)(); await draw(); };
async function correctTo38(list: 'ok' | 'fail' | 'hold') {
  await draw();
  expect(number()).toContain('48');
  await press('report-value-change-v-1');
  Object.assign(world, { value: '38', corrected: new Set(['v-1']), marksFail: true, list });
  (sheet()!.props.onSaved as () => void)(); await draw();
}
beforeEach(() => { resetRender(); Object.assign(world, { value: '48', list: 'ok', held: [], corrected: new Set(), marksFail: false, focused: [] }); });

describe('STORY-114 AC6 the values of a report after a saved correction (Android)', () => {
  it('STORY-114 the new number carries "Corrected", also when the marks cannot be read again', async () => {
    await correctTo38('ok');
    expect(number()).toContain('38');
    expect(has('report-value-corrected-v-1')).toBe(true);
  });
  it('STORY-114 the sheet is closed before the new number is there: "Loading" under the heading, never the old number', async () => {
    await correctTo38('hold');
    expect(has('report-value-corrected-v-1')).toBe(false); // the old number under the sheet never gets the mark
    await closeSheet();
    expect(world.focused).toEqual(['report-values-title']);
    expect(has('report-values-title')).toBe(true);
    expect(has('report-values-loading')).toBe(true);
    expect(number()).toBeNull();
    world.held.splice(0).forEach((go) => go()); await draw();
    expect(number()).toContain('38');
    expect(has('report-value-corrected-v-1')).toBe(true);
  });
  it('STORY-114 the new values cannot be read: the heading stays and says so, and "Try again" brings 38 with its mark', async () => {
    await correctTo38('fail');
    await closeSheet();
    expect(number()).toBeNull();
    expect(has('report-values-title')).toBe(true);
    expect(has('report-values-error')).toBe(true);
    expect(world.focused).toEqual(['words:common.loadFailed']); // once, and not the heading before it
    world.list = 'hold'; await press('report-values-retry');
    expect(world.focused.at(-1)).toBe('report-values-title');
    expect(has('report-values-title')).toBe(true);
    expect(has('report-values-loading')).toBe(true);
    world.list = 'ok'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(number()).toContain('38');
    expect(has('report-value-corrected-v-1')).toBe(true);
  });
  it('STORY-114 corrected again after a failed read, and the sheet closed early: "Loading", not "could not load"', async () => {
    await correctTo38('fail');
    world.list = 'hold'; (sheet()!.props.onSaved as () => void)(); await draw();
    await closeSheet();
    expect(has('report-values-error')).toBe(false);
    expect(has('report-values-loading')).toBe(true);
    world.list = 'ok'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(number()).toContain('38');
  });
});
