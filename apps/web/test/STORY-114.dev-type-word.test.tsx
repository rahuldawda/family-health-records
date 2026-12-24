// STORY-114 (design ruling): "Type a word instead" on a stored number. Made-up values.
import { describe, expect, it, vi } from 'vitest';
import { createCorrection, type CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-dom', async (load) => ({ ...(await load<typeof import('react-dom')>()), flushSync: (f: () => void) => f() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const { EditStep } = await import('../src/corrections/ValueSheet.tsx');

const value: CorrectionValue = { id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL 142', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14' };

describe('STORY-114 "Type a word instead" (web)', () => {
  it('STORY-114 it keeps what is typed, switches to letters, puts the focus back in the field and goes away', async () => {
    resetRender();
    const store = createCorrection({ api: { read: async () => ({ ok: true as const, value }), correct: async () => ({ ok: true as const, version: 2 }), correctedIds: async () => new Set<string>() }, token: async () => 't' });
    await store.open('v-1'); store.edit(); store.setValue('14');
    const draw = () => renderSettled(<EditStep state={store.state()} store={store} value={value} online calm={false} personName="Asha" picture={null} />);
    let tree = await draw();
    const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
    expect(el('correct-field').props.inputMode).toBe('decimal');
    const focus = vi.fn();
    (el('correct-field').props.ref as { current: unknown }).current = { focus };
    (el('correct-word').props.onClick as () => void)();
    tree = await draw();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(el('correct-field').props.inputMode).toBe('text');
    expect(el('correct-field').props.value).toBe('14');
    expect(byTestId(tree, 'correct-word')).toBeNull();
  });
});
