// STORY-051: what is typed on one person's emergency card never reaches another person's form or card. The real EmergencyFlow runs with plain hooks, and the SAME hook cells are used
// when the person changes, as when a key is missing: the state itself must be tied to its person. Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEmergencyDrafts, emptyCard, type EmergencyCardInput, type FamilyApi } from '@fhr/core';

const h = vi.hoisted(() => ({ at: 0, cells: [] as { v?: unknown; deps?: unknown[] | undefined; clean?: unknown }[], effects: [] as (() => void)[] }));
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react', async (original) => {
  const changed = (prev: unknown[] | undefined, next: unknown[] | undefined) => !prev || !next || next.length !== prev.length || next.some((d, n) => !Object.is(d, prev[n]));
  const cell = (init: () => unknown) => (h.cells[h.at++] ??= { v: init() });
  return {
    ...(await original<typeof import('react')>()),
    useState: (init: unknown) => { const c = cell(() => (typeof init === 'function' ? (init as () => unknown)() : init)); return [c.v, (n: unknown) => { c.v = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; }]; },
    useRef: (init: unknown) => cell(() => ({ current: init })).v,
    useEffect: (fn: () => unknown, deps?: unknown[]) => {
      const i = h.at++; const c = h.cells[i];
      if (c && !changed(c.deps, deps)) return;
      h.effects.push(() => { if (typeof c?.clean === 'function') (c.clean as () => void)(); h.cells[i]!.clean = fn(); });
      h.cells[i] = { deps };
    },
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  };
});
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');
const { clearKnownNames } = await import('../src/FamilyFlow.tsx');

type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const find = (n: ReactNode, name: string): El | null => {
  if (Array.isArray(n)) return n.reduce<El | null>((a, x) => a ?? find(x, name), null);
  if (!isValidElement(n)) return null;
  const e = n as El;
  return (e.type as { name?: string }).name === name ? e : find(e.props.children, name);
};
const form = (n: ReactNode) => find(n, 'EditEmergencyCard');
const view = (n: ReactNode) => find(n, 'EmergencyCardView');
const card = (typed: string): EmergencyCardInput => ({ bloodGroup: 'O-', allergies: [typed], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });

async function open() {
  const writes: string[] = [];
  let release: () => void = () => {};
  const gate = { hold: null as Promise<void> | null, fail: false };
  const holdSaves = () => { gate.hold = new Promise<void>((r) => { release = r; }); };
  const port = { get: async () => ({ data: null, error: null }), upsert: async (id: string, _row: unknown, since?: string | null) => { if (since !== undefined && since !== ((reads.row as { updated_at?: string } | null)?.updated_at ?? null)) return { error: { code: 'changed' } }; writes.push(id); await gate.hold; return { error: gate.fail ? { message: 'no' } : null }; } };
  const reads = { hold: null as Promise<void> | null, fail: false, code: 'failed', row: null as unknown };
  let online = true;
  const api = {
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: 'me', group_id: 'g', role: 'owner', own_profile_id: 'aaa' }], profiles: [{ id: 'aaa', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'me', managed_by: null }, { id: 'bbb', full_name: 'Ravi Synthetic', date_of_birth: '1962-01-01', account_id: null, managed_by: null }] }),
    emergencyCard: async () => { await reads.hold; return reads.fail ? { ok: false, code: reads.code } : { ok: true, row: reads.row }; },
    emergencyCardPort: () => port,
  } as unknown as FamilyApi;
  const token = async () => `x.${btoa(JSON.stringify({ sub: 'me' }))}.y`;
  let personId = 'aaa';
  const render = () => {
    let out: ReactNode = null;
    for (let i = 0; i < 2; i++) {
      h.at = 0;
      out = EmergencyFlow({ api, token, online, look: 'standard', personId }) as ReactNode;
      for (const run of h.effects.splice(0)) run();
    }
    return out;
  };
  const settle = async () => { for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 0)); render(); } return render(); };
  const go = async (id: string) => { personId = id; return settle(); };
  const edit = async () => { (view(render())!.props.onEdit as () => void)(); return settle(); };
  await settle();
  const holdReads = () => { reads.hold = new Promise<void>(() => {}); };
  const setOnline = async (v: boolean) => { online = v; return settle(); };
  return { render, settle, go, edit, writes, reads, setOnline, holdSaves, failSaves: () => { gate.fail = true; }, holdReads, release: () => release() };
}

describe('STORY-051 one person\'s typing never reaches another person', () => {
  beforeEach(() => { h.cells.length = 0; h.effects.length = 0; clearKnownNames(); });

  it('STORY-051 the form shows whose card it is', async () => {
    const t = await open();
    const out = await t.edit();
    expect(find(out, 'PageTitle')!.props.children).toBe('Asha Synthetic');
    expect(form(out)).not.toBeNull();
  });

  it('STORY-051 typed for A, then B: no form and no text of A; Edit on B starts empty and is a new form', async () => {
    const t = await open();
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('typed for A'));
    const keyA = form(t.render())!.key;
    const onB = await t.go('bbb');
    expect(form(onB)).toBeNull();
    const editing = await t.edit();
    expect(form(editing)!.props.draft).toBeUndefined();
    expect(form(editing)!.props.typing).toBeUndefined();
    expect(form(editing)!.key).not.toBe(keyA);
  });

  it('STORY-051 A\'s draft is kept in memory: back on A the card is shown, and Edit brings the typing back; Cancel discards it', async () => {
    const t = await open();
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('typed for A'));
    (form(t.render())!.props.onTyping as (x: unknown) => void)({ allergies: 'half a word', conditions: '', medicines: '' });
    await t.go('bbb');
    const back = await t.go('aaa');
    expect(form(back)).toBeNull();
    const editing = await t.edit();
    expect(form(editing)!.props.draft).toEqual(card('typed for A'));
    expect(form(editing)!.props.typing).toEqual({ allergies: 'half a word', conditions: '', medicines: '' });
    (form(editing)!.props.onCancel as () => void)();
    const again = await t.edit();
    expect(form(again)!.props.draft).toBeUndefined();
  });

  it('STORY-051 sign-out drops every draft', async () => {
    const t = await open();
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('typed for A'));
    await t.go('bbb');
    clearKnownNames();
    await t.go('aaa');
    expect(form(await t.edit())!.props.draft).toBeUndefined();
  });

  it('STORY-051 saving B writes only B', async () => {
    const t = await open();
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('typed for A'));
    await t.go('bbb');
    (form(await t.edit())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed for B'));
    await t.settle();
    expect(t.writes).toEqual(['bbb']);
  });

  it('STORY-051 a late save answer for A does not close or mark B\'s form', async () => {
    const t = await open();
    t.holdSaves();
    (form(await t.edit())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed for A'));
    await t.settle();
    await t.go('bbb');
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('typed for B'));
    t.release();
    const out = await t.settle();
    expect(t.writes).toEqual(['aaa']);
    expect(form(out)!.props.status).toBe('idle');
    expect(form(out)!.props.draft).toEqual(card('typed for B'));
  });

  it('STORY-051 the page is at its top whenever a card or the form opens: Edit, Cancel, Save, another person', async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('window', { scrollTo });
    const t = await open();
    const moved = async (act: () => unknown) => { scrollTo.mockClear(); await act(); await t.settle(); return scrollTo.mock.calls; };
    expect(await moved(() => t.edit())).toEqual([[0, 0]]);
    expect(await moved(() => (form(t.render())!.props.onCancel as () => void)())).toEqual([[0, 0]]);
    await t.edit();
    expect(await moved(() => (form(t.render())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed')))).toEqual([[0, 0]]);
    expect(await moved(() => t.go('bbb'))).toEqual([[0, 0]]);
    // typing does not move the page
    await t.edit();
    expect(await moved(() => (form(t.render())!.props.onChange as (d: EmergencyCardInput) => void)(card('more')))).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('STORY-051 after Save the old card is not shown: "Loading" until the card has been read again', async () => {
    const t = await open();
    expect(view(t.render())!.props.status).toBe('online');
    await t.edit();
    t.holdReads();
    (form(await t.render())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed'));
    const out = await t.settle();
    expect(view(out)!.props.status).toBe('loading');
    expect(view(out)!.props.card).toBeNull();
  });

  const ROW = { blood_group: 'A+', allergies: ['Saved for A'], conditions: [], medicines: [], contact_name: null, contact_relationship: null, contact_phone: null, contact_told_at: null, updated_at: '2026-01-02T00:00:00Z' };

  it('STORY-051 the form keeps the card it opened with when the connection drops and the card cannot be read again', async () => {
    const t = await open();
    t.reads.row = ROW;
    await t.go('bbb');
    await t.go('aaa');
    const before = form(await t.edit())!.props.card as EmergencyCardInput;
    expect(before.allergies).toEqual(['Saved for A']);
    await t.setOnline(false);
    t.reads.fail = true;
    const out = await t.setOnline(true);
    expect(form(out)!.props.card).toEqual(before);
  });

  it('STORY-051 Save on an empty form nobody touched writes nothing, so it cannot empty a card', async () => {
    const t = await open();
    const editing = await t.edit();
    (form(editing)!.props.onSave as (c: EmergencyCardInput) => void)(emptyCard());
    const out = await t.settle();
    expect(t.writes).toEqual([]);
    expect(form(out)).toBeNull();
  });

  it('STORY-051 a card the person emptied is saved empty', async () => {
    const t = await open();
    t.reads.row = ROW;
    await t.go('bbb');
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(emptyCard());
    (form(t.render())!.props.onSave as (c: EmergencyCardInput) => void)(emptyCard());
    await t.settle();
    expect(t.writes).toEqual(['bbb']);
  });

  // Save on a slow connection, Cancel, then "Edit card" again: the form must not open on the card as it was before that save, or go blank when the save arrives
  it('STORY-051 while a save of this card is under way there is no "Edit card": it says Loading, then opens on the card as saved', async () => {
    const t = await open();
    t.reads.row = ROW;
    await t.go('bbb');
    await t.go('aaa');
    t.holdSaves();
    (form(await t.edit())!.props.onSave as (c: EmergencyCardInput) => void)(card('added by the first save'));
    await t.settle();
    (form(t.render())!.props.onCancel as () => void)();
    const waiting = await t.settle();
    expect(view(waiting)!.props.status).toBe('loading');
    expect(view(waiting)!.props.card).toBeNull();
    const elsewhere = await t.go('bbb');
    expect(view(elsewhere)!.props.status).toBe('online');
    expect(view(await t.go('aaa'))!.props.status).toBe('loading');
    t.reads.row = { ...ROW, allergies: ['added by the first save'] };
    t.release();
    const after = await t.settle();
    expect(view(after)!.props.status).toBe('online');
    expect((form(await t.edit())!.props.card as EmergencyCardInput).allergies).toEqual(['added by the first save']);
  });

  it('STORY-051 a save that got no answer is read again too: the next Edit starts from what is there', async () => {
    const t = await open();
    t.reads.row = ROW;
    await t.go('bbb');
    await t.go('aaa');
    t.holdSaves();
    (form(await t.edit())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed'));
    await t.settle();
    (form(t.render())!.props.onCancel as () => void)();
    t.reads.row = { ...ROW, allergies: ['what the server has'] };
    t.failSaves();
    t.release();
    await t.settle();
    expect((view(t.render())!.props.card as EmergencyCardInput).allergies).toEqual(['what the server has']);
  });

  it('STORY-051 a save that fails after its form was left is said on that person\'s card only, until the form is cancelled', async () => {
    const t = await open();
    t.holdSaves();
    (form(await t.edit())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed for A'));
    await t.settle();
    await t.go('bbb');
    t.failSaves();
    t.release();
    expect(view(await t.settle())!.props.saveProblem).toBeUndefined();
    expect(view(await t.go('aaa'))!.props.saveProblem).toBe('failed');
    (form(await t.edit())!.props.onCancel as () => void)();
    expect(view(await t.settle())!.props.saveProblem).toBeUndefined();
  });

  it('STORY-051 a card changed since the draft began is not written over: the form says so, and Delete shows the newer card', async () => {
    const t = await open();
    t.reads.row = ROW;
    await t.go('bbb');
    await t.go('aaa');
    (form(await t.edit())!.props.onChange as (d: EmergencyCardInput) => void)(card('mine'));
    t.reads.row = { ...ROW, allergies: ['theirs'], updated_at: '2026-01-03T00:00:00Z' };
    (form(t.render())!.props.onSave as (c: EmergencyCardInput) => void)(card('mine'));
    const out = await t.settle();
    expect(t.writes).toEqual([]);
    expect(form(out)!.props).toMatchObject({ changed: { conflicts: ['allergies'] }, draft: card('mine'), status: 'idle' });
    (form(out)!.props.onSeeNew as () => void)();
    const seen = await t.settle();
    expect(view(seen)!.props.saveProblem).toBe('changed');
    const again = await t.edit();
    expect(form(again)!.props.changed).toMatchObject({ conflicts: ['allergies'] });
    (form(again)!.props.onDiscardTyped as () => void)();
    const fresh = await t.settle();
    expect(form(fresh)!.props).toMatchObject({ changed: undefined, draft: undefined });
    expect((form(fresh)!.props.card as EmergencyCardInput).allergies).toEqual(['theirs']);
  });
});

describe('STORY-051 Cancel and "Delete what I typed" can be undone (web)', () => {
  beforeEach(() => { h.cells.length = 0; h.effects.length = 0; clearKnownNames(); clearEmergencyDrafts(); });
  const snack = (n: ReactNode) => find(n, 'Snackbar');
  const press = (n: ReactNode, name: 'onCancel' | 'onDiscardTyped' | 'onUndo') => ((name === 'onUndo' ? snack(n)! : form(n)!).props[name] as () => void)();
  const type = (n: ReactNode, x: string) => (form(n)!.props.onChange as (d: EmergencyCardInput) => void)(card(x));

  it('STORY-051 Cancel closes at once and offers Undo, which brings everything typed back', async () => {
    const t = await open();
    type(await t.edit(), 'typed');
    (form(t.render())!.props.onTyping as (x: unknown) => void)({ allergies: 'half', conditions: '', medicines: '' });
    press(t.render(), 'onCancel');
    const shut = await t.settle();
    expect(form(shut)).toBeNull();
    expect(snack(shut)!.props).toMatchObject({ testId: 'ec-typed-undo', undoTestId: 'ec-typed-undo-button', message: 'emergency.typedDeleted' });
    press(shut, 'onUndo');
    const back = await t.settle();
    expect(form(back)!.props.draft).toEqual(card('typed'));
    expect(form(back)!.props.typing).toMatchObject({ allergies: 'half' });
    expect(snack(back)).toBeNull();
  });

  it('STORY-051 nothing typed: no snackbar', async () => {
    const t = await open();
    await t.edit();
    press(t.render(), 'onCancel');
    expect(snack(await t.settle())).toBeNull();
  });

  it('STORY-051 the snackbar ending, or another person, forgets it', async () => {
    const t = await open();
    type(await t.edit(), 'typed');
    press(t.render(), 'onCancel');
    (snack(await t.settle())!.props.onDismiss as () => void)();
    expect(snack(await t.settle())).toBeNull();
    type(await t.edit(), 'typed');
    press(t.render(), 'onCancel');
    await t.settle();
    await t.go('bbb');
    expect(snack(await t.go('aaa'))).toBeNull();
  });

  it('STORY-051 the server refuses the card while "Undo" is up: nothing typed can be brought back', async () => {
    const t = await open();
    type(await t.edit(), 'typed');
    press(t.render(), 'onCancel');
    expect(snack(await t.settle())).not.toBeNull();
    t.reads.fail = true; t.reads.code = 'refused';
    await t.setOnline(false);
    expect(snack(await t.setOnline(true))).toBeNull();
  });

  it('STORY-051 "Delete what I typed": the new card in the form, and Undo puts the draft and the notice back', async () => {
    const t = await open();
    type(await t.edit(), 'typed');
    t.reads.row = { updated_at: '2026-01-01T00:00:09Z', allergies: ['Theirs'], conditions: [], medicines: [] };
    (form(t.render())!.props.onSave as (c: EmergencyCardInput) => void)(card('typed'));
    const moved = await t.settle();
    expect(form(moved)!.props.changed).toBeDefined();
    const seen: string[] = [];
    vi.stubGlobal('window', { scrollTo: (x: number, y: number) => seen.push(`scroll ${x} ${y}`) });
    vi.stubGlobal('document', { querySelector: (sel: string) => ({ focus: () => seen.push(sel) }) });
    press(moved, 'onDiscardTyped');
    // the button pressed is gone: the person is taken to the top of the form and its title, not left in the middle of it
    expect(seen).toEqual(['scroll 0 0', '[data-testid="ec-title"]']);
    vi.unstubAllGlobals();
    const gone = await t.settle();
    expect(form(gone)!.props.changed).toBeUndefined();
    expect(snack(gone)).not.toBeNull();
    press(gone, 'onUndo');
    const back = await t.settle();
    expect(form(back)!.props.draft).toMatchObject({ allergies: ['typed'] });
    expect(form(back)!.props.changed).toBeDefined();
  });
});
