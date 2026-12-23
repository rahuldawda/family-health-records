// STORY-051, STORY-050: on Android the answer to an emergency card save goes only to the form it was sent from, the form says whose card it is, and typing is never dropped.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cardToRow, clearEmergencyDrafts } from '@fhr/core';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Text: 'Text', ScrollView: 'ScrollView', BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const card = (allergy: string) => ({ bloodGroup: 'O+' as const, allergies: [allergy], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });
const profile = (id: string, name: string, account: string | null) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: null, group_id: 'g' });

function world(saved: ReturnType<typeof card> | null = null) {
  const saves: { ok: () => void; refuse: () => void }[] = [];
  const api = {
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-a' }], profiles: [profile('p-a', 'Asha Rao', ME), profile('p-b', 'Bina Rao', null)] }),
    emergencyCard: async () => ({ ok: true, row: saved ? cardToRow(saved, { now: new Date() }) : null }),
    offlineEmergencyCards: async () => ({ ok: true, cards: [] }),
    emergencyCardPort: () => ({
      upsert: () => new Promise((resolve) => { saves.push({ ok: () => resolve({ error: null }), refuse: () => resolve({ error: { code: '42501', message: 'no' } }) }); }),
      get: async () => ({ data: null, error: null }),
    }),
  } as never;
  return { api, saves };
}
let online = true;
let backRef: { current: (() => boolean) | null };
const token = async () => TOKEN;
const canOpen = async () => false;
const show = (w: ReturnType<typeof world>) => runner.current!.settle(EmergencyFlow, { api: w.api, store: null, token, online, look: 'standard', canOpen, onCall: () => {}, onExit: () => {}, backRef } as never);
const one = async (w: ReturnType<typeof world>, name: string) => all(await show(w), name)[0]?.props ?? null;
const editor = (w: ReturnType<typeof world>) => one(w, 'EditEmergencyCard');
const later = () => new Promise((r) => setTimeout(r, 0));
async function edit(w: ReturnType<typeof world>, id: string) {
  (await one(w, 'WhoseCard'))!['onOpen'](id);
  (await one(w, 'EmergencyCardView'))!['onEdit']();
}
/** A's card is sent; the person cancels, goes back to the list and starts B's card. */
async function leaveForB(w: ReturnType<typeof world>) {
  await edit(w, 'p-a');
  (await editor(w))!['onSave'](card('Penicillin'));
  await show(w);
  (await editor(w))!['onCancel']();
  await show(w);
  backRef.current!();
  await edit(w, 'p-b');
  (await editor(w))!['onChange'](card('Peanuts'));
  await show(w);
}

beforeEach(() => { runner.current!.reset(); clearEmergencyDrafts(); online = true; backRef = { current: null }; });

describe('STORY-051 a late emergency card save', () => {
  it("STORY-051 success for A leaves B's form open with B's typing", async () => {
    const w = world();
    await leaveForB(w);
    w.saves[0]!.ok(); await later();
    const form = await editor(w);
    expect(form).not.toBeNull();
    expect(form!['draft']).toEqual(card('Peanuts'));
    expect(form!['status']).toBe('idle');
  });
  it("STORY-051 failure for A says nothing on B's form", async () => {
    const w = world();
    await leaveForB(w);
    w.saves[0]!.refuse(); await later();
    expect((await editor(w))!['status']).toBe('idle');
  });
  it('STORY-051 failure for a form that was cancelled says nothing on the next form of the same person', async () => {
    const w = world();
    await edit(w, 'p-a');
    (await editor(w))!['onSave'](card('Penicillin'));
    await show(w);
    (await editor(w))!['onCancel']();
    (await one(w, 'EmergencyCardView'))!['onEdit']();
    await show(w);
    w.saves[0]!.refuse(); await later();
    expect((await editor(w))!['status']).toBe('idle');
  });
  it('STORY-051 the form that sent it still hears the answer', async () => {
    const w = world();
    await edit(w, 'p-a');
    (await editor(w))!['onSave'](card('Penicillin'));
    await show(w);
    w.saves[0]!.refuse(); await later();
    expect((await editor(w))!['status']).toBe('failed');
  });
  it("STORY-051 what was typed for A is never in B's form", async () => {
    const w = world();
    await edit(w, 'p-a');
    (await editor(w))!['onChange'](card('Penicillin'));
    await show(w);
    backRef.current!();
    await show(w);
    backRef.current!();
    await edit(w, 'p-b');
    expect((await editor(w))!['draft']).toBeUndefined();
  });
  it('STORY-051 the connection dropping and returning keeps the open form and its typing', async () => {
    const w = world();
    await edit(w, 'p-b');
    (await editor(w))!['onChange'](card('Peanuts'));
    await show(w);
    online = false; await show(w);
    expect((await editor(w))?.['draft']).toEqual(card('Peanuts'));
    online = true; await show(w);
    expect((await editor(w))?.['draft']).toEqual(card('Peanuts'));
  });
});

describe('STORY-051 the card behind an open form', () => {
  it('STORY-051 losing the connection with no saved copy never empties the form, so a save cannot wipe the card', async () => {
    const w = world(card('Peanuts'));
    await edit(w, 'p-b');
    online = false;
    expect((await editor(w))!['card']).toEqual(card('Peanuts'));
  });
});

describe('STORY-050 the form says whose card it is', () => {
  it("STORY-050 the person's name is the heading directly above the form", async () => {
    const w = world();
    await edit(w, 'p-b');
    const tree = await show(w);
    const title = all(tree, 'Text').find((x) => x.props['testID'] === 'ec-title');
    expect(title?.props['children']).toBe('Bina Rao');
    expect(title?.props['accessibilityRole']).toBe('header');
    const inside = all(tree, 'ScrollView')[0]!.props['children'] as { props: Record<string, unknown>; type: { name?: string } | string }[];
    expect([inside[0]!.props['testID'], (inside[1]!.type as { name: string }).name]).toEqual(['ec-title', 'EditEmergencyCard']);
  });
});
