// STORY-134 (STORY-127 AC10), Android: after "Add a missing value" the list of the report stays on the screen while it is read again, so the page keeps its place and the button its focus (round 2 of the flows, 2 January 2027).
// A corrected value is another matter: its old number goes at once (STORY-114.dev-report-reread). Made-up values only.
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ value: '48', list: 'ok' as 'ok' | 'fail' | 'hold', held: [] as (() => void)[], corrected: new Set<string>(), marksFail: false, added: false, nodes: [] as string[], focused: [] as string[] }));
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
  return world.list === 'fail' ? { ok: false } : { ok: true, values: [value(), ...(world.added ? [{ ...value(), id: 'v-2', valueOriginal: '7' }] : [])] };
} } }));
// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 100 ? 0 : ms));

const { ReportValuesHost } = await import('../src/reports/ReportValuesHost.tsx');
const api = {} as never;
const token = async () => 'token';
let tree: (Node | string)[] = [];
let count = 0;
const draw = async () => { for (let i = 0; i < 6; i++) tree = await renderSettled(<ReportValuesHost documentId="d-1" api={api} personId="p-1" personName="Asha" token={token} online added={count} onAdd={() => {}} line={null} date="14 Jun 2026" inTrash={false} onSee={() => {}} />); await new Promise((done) => real(done, 5)); };
const has = (id: string) => byTestId(tree, id) !== null;
const number = (id: string) => { const n = byTestId(tree, `report-value-value-${id}`); return n ? textOf(n.children) : null; };
const add = async (list: 'ok' | 'fail' | 'hold') => { await draw(); Object.assign(world, { added: true, list }); count++; await draw(); };
beforeEach(() => { resetRender(); count = 0; Object.assign(world, { value: '48', list: 'ok', held: [], corrected: new Set(), marksFail: false, added: false, focused: [] }); });

describe('STORY-134 (STORY-127 AC10) the list after a value was added', () => {
  it('STORY-134 it stays while it is read again, with the button under it, and the new value comes in', async () => {
    await add('hold');
    expect(number('v-1')).toContain('48'); expect(has('report-values-loading')).toBe(false); expect(has('report-add-value')).toBe(true);
    world.held.splice(0).forEach((go) => go()); await draw();
    expect(number('v-1')).toContain('48'); expect(number('v-2')).toContain('7');
  });
  it('STORY-134 it cannot be read again: that is said, as before', async () => { await add('fail'); expect(has('report-values-error')).toBe(true); });
});
