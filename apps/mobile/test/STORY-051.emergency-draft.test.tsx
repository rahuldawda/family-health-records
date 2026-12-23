// STORY-051 (EC-3) on Android: leaving keeps what was typed, in memory only and for that person; after Save the old saved card is never shown again.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cardToRow, clearEmergencyDrafts, emptyCard } from '@fhr/core';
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
const TYPING = { allergies: 'half a word', conditions: '', medicines: '' };

/** The server and the phone's saved copy hold `Old`. Reads of the card can be held back or made to fail. */
function world() {
  const w = { server: card('Old'), held: false, down: false, release: [] as (() => void)[], saves: [] as (() => void)[], disk: [] as unknown[] };
  const api = {
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-a' }], profiles: [profile('p-a', 'Asha Rao', ME), profile('p-b', 'Bina Rao', null)] }),
    emergencyCard: async () => {
      if (w.held) await new Promise<void>((r) => w.release.push(r));
      return w.down ? { ok: false, code: 'offline' } : { ok: true, row: cardToRow(w.server, { now: new Date() }) };
    },
    offlineEmergencyCards: async () => ({ ok: true, cards: [] }),
    emergencyCardPort: () => ({ upsert: () => new Promise((resolve) => { w.saves.push(() => resolve({ error: null })); }), get: async () => ({ data: null, error: null }) }),
  } as never;
  const store = {
    ids: async () => ['p-a'], sync: async (x: unknown) => { w.disk.push(x); return true; },
    read: async () => ({ state: 'ok', profileName: 'Asha Rao', birthDate: '1950-01-01', card: card('Old'), updatedAt: '2026-01-01T00:00:00Z' }),
  } as never;
  return Object.assign(w, { api, store });
}
type World = ReturnType<typeof world>;
let backRef: { current: (() => boolean) | null };
const token = async () => TOKEN;
const canOpen = async () => false;
const show = (w: World) => runner.current!.settle(EmergencyFlow, { api: w.api, store: w.store, token, online: true, look: 'standard', canOpen, onCall: () => {}, onExit: () => {}, backRef } as never);
const one = async (w: World, name: string) => all(await show(w), name)[0]?.props ?? null;
const editor = (w: World) => one(w, 'EditEmergencyCard');
const view = (w: World) => one(w, 'EmergencyCardView');
const later = () => new Promise((r) => setTimeout(r, 0));
const open = async (w: World, id: string) => { (await one(w, 'WhoseCard'))!['onOpen'](id); };
const edit = async (w: World) => { (await view(w))!['onEdit'](); };
const back = async (w: World) => { backRef.current!(); await show(w); };
/** A new mount, as after leaving the emergency screens for Home. */
const remount = () => { runner.current!.reset(); };
async function type(w: World, x: string) {
  (await editor(w))!['onChange'](card(x));
  (await editor(w))!['onTyping'](TYPING);
  await show(w);
}

beforeEach(() => { runner.current!.reset(); clearEmergencyDrafts(); backRef = { current: null }; });

describe('STORY-051 leaving keeps the draft (EC-3)', () => {
  it('STORY-051 Back, then Edit: what was typed is there, also the text not yet added', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    await back(w);
    await edit(w);
    expect(await editor(w)).toMatchObject({ draft: card('Penicillin'), typing: TYPING });
  });
  it('STORY-051 it is still there after leaving the emergency screens', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    remount();
    await open(w, 'p-a'); await edit(w);
    expect((await editor(w))!['draft']).toEqual(card('Penicillin'));
  });
  it('STORY-051 Cancel discards it', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onCancel']();
    await edit(w);
    expect((await editor(w))!['draft']).toBeUndefined();
  });
  it('STORY-051 a draft is on no card and in no other form, and nothing of it goes to the phone storage', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    await back(w);
    expect((await view(w))!['card']).toEqual(card('Old'));
    await back(w);
    await open(w, 'p-b'); await edit(w);
    expect(await editor(w)).toMatchObject({ draft: undefined, typing: undefined });
    expect(JSON.stringify(w.disk)).not.toContain('Penicillin');
  });
  it('STORY-051 sign-out, and every session that ends, clears the drafts', () => {
    const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/const endOffline = useCallback\(async [^\n]*\n[^\n]*\n\s*clearEmergencyDrafts\(\);/);
    expect(app).toMatch(/event === 'SIGNED_OUT'\) \{ sweepEngineTemps\(\); clearEmergencyDrafts\(\);/);
  });
});

describe('STORY-051 after Save the old saved card is not shown', () => {
  async function saveWithReadHeld(w: World) {
    await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await show(w);
    w.held = true; w.server = card('New');
  }
  const answer = async (w: World) => { w.held = false; w.release.forEach((r) => r()); await later(); };
  it('STORY-051 it says Loading until the server answers, then shows the new card', async () => {
    const w = world(); await saveWithReadHeld(w);
    w.saves[0]!(); await later();
    expect(await view(w)).toMatchObject({ card: null, status: 'loading' });
    await answer(w);
    expect(await view(w)).toMatchObject({ card: card('New'), status: 'online' });
  });
  it('STORY-051 the save answers after the person left: opening the card again does not show the old copy', async () => {
    const w = world(); await saveWithReadHeld(w);
    remount();
    w.saves[0]!(); await later();
    await open(w, 'p-a');
    expect(await view(w)).toMatchObject({ card: null, status: 'loading' });
  });
  it('STORY-051 when the server cannot be read after Save, the saved values show, not the old copy', async () => {
    const w = world(); await saveWithReadHeld(w);
    w.saves[0]!(); await later();
    w.down = true; await answer(w);
    expect(await view(w)).toMatchObject({ card: card('New'), updatedAt: null, status: 'online' });
  });
  it('STORY-051 while a save is under way the card says Loading, so no form is opened on the old values', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await back(w);
    expect(await view(w)).toMatchObject({ card: null, status: 'loading' });
  });
  it('STORY-051 an untouched empty form writes nothing', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](emptyCard());
    await show(w);
    expect(w.saves).toHaveLength(0);
    expect(await editor(w)).toBeNull();
  });
});
