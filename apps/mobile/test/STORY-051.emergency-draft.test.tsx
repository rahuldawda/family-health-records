// STORY-051 (EC-3) on Android: leaving keeps what was typed, in memory only and for that person; after Save the old saved card is never shown again.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cardToRow, clearEmergencyDrafts, emptyCard } from '@fhr/core';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner>, focused: [] as string[] }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Text: 'Text', ScrollView: 'ScrollView', AccessibilityInfo: { sendAccessibilityEvent: (node: string) => { runner.focused.push(node); } }, Pressable: 'Pressable', BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const card = (allergy: string) => ({ bloodGroup: 'O+' as const, allergies: [allergy], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });
const profile = (id: string, name: string, account: string | null) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: account, managed_by: account ? null : ME, relationship: null, approved_at: null, group_id: 'g' });
const TYPING = { allergies: 'half a word', conditions: '', medicines: '' };

/** The server and the phone's saved copy hold `Old`. Reads of the card can be held back or made to fail. */
function world() {
  const w = { server: card('Old'), copy: card('Old'), online: true, held: false, down: false, getDown: false, syncFails: false, version: '2026-01-01T00:00:01Z', sent: [] as unknown[], rows: [] as { allergies: string[]; medicines: string[] }[], answerWith: null as null | 'failed' | 'refused' | 'throws', noToken: false, reads: 0, look: 'standard' as 'standard' | 'calm', saved: true as boolean | 'damaged', release: [] as (() => void)[], saves: [] as ((error?: unknown) => void)[], disk: [] as unknown[] };
  const api = {
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-a' }], profiles: [profile('p-a', 'Asha Rao', ME), profile('p-b', 'Bina Rao', null)] }),
    emergencyCard: async () => {
      w.reads++;
      if (w.held) await new Promise<void>((r) => w.release.push(r));
      if (w.answerWith === 'throws') throw new Error('boom');
      if (w.answerWith) return { ok: false, code: w.answerWith };
      return w.down ? { ok: false, code: 'offline' } : { ok: true, row: { ...cardToRow(w.server, { now: new Date() }), updated_at: w.version } };
    },
    offlineEmergencyCards: async () => ({ ok: true, cards: [] }),
    // a save waits for `w.saves[n]`: no argument accepts it, `lost` drops the connection, anything else is the server's refusal
    emergencyCardPort: () => ({
      upsert: (_id: string, row: { allergies: string[]; medicines: string[] }, since?: string | null) => new Promise((resolve, reject) => {
        w.sent.push(since); w.rows.push(row);
        if (since !== undefined && since !== w.version) { resolve({ error: { code: 'changed' } }); return; }
        w.saves.push((error) => (error === 'lost' ? reject(new TypeError('Network request failed')) : resolve({ error: error ?? null })));
      }),
      get: async () => { if (w.getDown) throw new TypeError('Network request failed'); return { data: null, error: null }; },
    }),
  } as never;
  const store = {
    ids: async () => ['p-a'], sync: async (x: unknown) => { w.disk.push(x); if (w.syncFails) return false; w.copy = w.server; return true; },
    read: async () => (w.saved !== true ? { state: w.saved ? 'damaged' : 'none' } : { state: 'ok', profileName: 'Asha Rao', birthDate: '1950-01-01', card: w.copy, updatedAt: '2026-01-01T00:00:00Z' }),
  } as never;
  return Object.assign(w, { api, store });
}
type World = ReturnType<typeof world>;
let backRef: { current: (() => boolean) | null };
const token = async () => TOKEN;
const noToken = async () => '';
const canOpen = async () => false;
const show = (w: World) => runner.current!.settle(EmergencyFlow, { api: w.api, store: w.store, token: w.noToken ? noToken : token, online: w.online, look: w.look, canOpen, onCall: () => {}, onExit: () => {}, backRef } as never);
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

describe('STORY-051 the card opens from the saved copy unless that may be older than the last save', () => {
  const answer = async (w: World) => { w.held = false; w.release.splice(0).forEach((r) => r()); await later(); };
  /** Saves `New` over `Old` and lets the save answer with `outcome`, with the card read held back from then on. */
  async function save(w: World, outcome?: unknown) {
    await open(w, 'p-a'); await edit(w); await type(w, 'New');
    (await editor(w))!['onSave'](card('New'));
    await show(w);
    w.held = true; if (outcome === undefined) w.server = card('New');
    w.saves[0]!(outcome); await later(); await show(w);
  }
  const reopen = async (w: World) => { remount(); await open(w, 'p-a'); return (await view(w))!; };

  it('STORY-051 saved, read, copy replaced, left: it opens at once with a slow server', async () => {
    const w = world(); await save(w); await answer(w);
    w.held = true;
    expect(await reopen(w)).toMatchObject({ card: card('New'), status: 'online' });
  });
  it('STORY-051 saved and not read yet: no old values', async () => {
    const w = world(); await save(w);
    expect(await reopen(w)).toMatchObject({ card: null, status: 'loading' });
  });
  it('STORY-051 read but the copy not replaced: no old values with a slow server, and the read values offline', async () => {
    const w = world(); w.syncFails = true; await save(w); await answer(w);
    w.held = true;
    expect(await reopen(w)).toMatchObject({ card: null, status: 'loading' });
    w.online = false; remount();
    expect(await view(w)).toMatchObject({ card: card('New') });
  });
  it('STORY-051 a refused save: the saved copy opens at once', async () => {
    const w = world(); await save(w, { code: '42501' });
    expect(await reopen(w)).toMatchObject({ card: card('Old'), status: 'online' });
  });
  it('STORY-051 a save that got no answer: the saved copy opens at once, and the card says the save may not be saved', async () => {
    const w = world(); w.getDown = true; await save(w, 'lost');
    expect(await reopen(w)).toMatchObject({ card: card('Old'), status: 'online', saveProblem: 'unsure' });
  });
  it('STORY-051 Back during a save that then fails: the card says so, until the form is cancelled', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'New');
    (await editor(w))!['onSave'](card('New'));
    await back(w);
    w.saves[0]!({ code: '42501' }); await later();
    expect(await view(w)).toMatchObject({ card: card('Old'), saveProblem: 'failed' });
    await edit(w);
    (await editor(w))!['onCancel']();
    expect((await view(w))!['saveProblem']).toBeUndefined();
  });
  it('STORY-051 offline, values saved but not in the copy claim neither "saved on your phone" nor a date', async () => {
    const w = world(); await save(w);
    w.online = false; remount();
    expect(await view(w)).toMatchObject({ card: card('New'), updatedAt: null, status: 'online', canEdit: false });
  });
});

describe('STORY-051 "Edit card" only on a card the server has just sent', () => {
  it('STORY-051 a slow read: the saved copy shows without Edit; Edit comes with the answer and the form starts from it', async () => {
    const w = world(); w.server = card('Newer'); w.held = true;
    await open(w, 'p-a');
    expect(await view(w)).toMatchObject({ card: card('Old'), canEdit: false });
    w.held = false; w.release.splice(0).forEach((r) => r()); await later();
    expect(await view(w)).toMatchObject({ card: card('Newer'), canEdit: true });
    await edit(w);
    expect((await editor(w))!['card']).toEqual(card('Newer'));
  });
  it('STORY-051 offline there is no Edit; back online it comes with the server card', async () => {
    const w = world(); w.server = card('Newer'); w.online = false;
    // offline with one saved card, it opens at once, without the list
    expect(await view(w)).toMatchObject({ card: card('Old'), status: 'offline_saved', canEdit: false });
    w.online = true;
    await show(w); await later();
    expect(await view(w)).toMatchObject({ card: card('Newer'), canEdit: true });
  });
});

describe('STORY-051 a server error that is not "offline" keeps the card saved on the phone', () => {
  /** What the card view draws for the props the flow gave it. */
  const drawn = async (w: World) => {
    const tree = EmergencyCardView((await view(w)) as never);
    const found: { id: string; text: string }[] = [];
    const text = (n: unknown): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join(' ') : n && typeof n === 'object' ? text((n as { props?: { children?: unknown } }).props?.children) : '');
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (!n || typeof n !== 'object') return;
      const props = (n as { props?: { testID?: string; children?: unknown } }).props;
      if (props?.testID) found.push({ id: props.testID, text: text(props.children) });
      walk(props?.children);
    };
    walk(tree);
    return { ids: found.map((x) => x.id), of: (id: string) => found.find((x) => x.id === id)?.text, all: text(tree) };
  };

  for (const look of ['standard', 'calm'] as const) {
    for (const answer of ['failed', 'throws'] as const) {
      it(`STORY-051 ${look}, ${answer}: the saved card stays with its date and Call, no Edit, one line and Try again at the end`, async () => {
        const w = world(); w.look = look; w.copy = { ...card('Old'), contact: { name: 'Ravi', relationship: 'son', phone: '5550100', told: true } }; w.answerWith = answer;
        await open(w, 'p-a');
        expect(await view(w)).toMatchObject({ card: w.copy, updatedAt: '2026-01-01T00:00:00Z', status: 'unchecked', canEdit: false });
      });
    }
  }
  it('STORY-051 the line stands where the offline line does, Try again last, and it reads the card again', async () => {
    const w = world(); w.answerWith = 'failed';
    await open(w, 'p-a');
    const d = await drawn(w);
    expect(d.of('ec-unchecked')).toBe('emergency.uncheckedSaved');
    expect(d.ids.indexOf('ec-last-updated')).toBeLessThan(d.ids.indexOf('ec-unchecked')); // a saved copy says its age first; the card itself is its own part (STORY-132), after the two
    expect(d.ids.indexOf('ec-retry')).toBeGreaterThan(d.ids.indexOf('ec-last-updated'));
    expect(d.ids).toContain('ec-last-updated');
    expect(d.ids).not.toContain('ec-offline-saved');
    expect(d.ids).not.toContain('ec-edit');
    w.answerWith = null; w.server = card('Newer');
    (await view(w))!['onRetry']();
    await show(w); await later();
    expect(await view(w)).toMatchObject({ card: card('Newer'), status: 'online', canEdit: true });
  });
  it('STORY-051 the save line names "Edit card" only when that button is drawn', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await back(w);
    w.saves[0]!({ code: '42501' }); await later();
    const line = async () => { const d = await drawn(w); return [d.of('ec-save-problem'), d.ids.includes('ec-edit')]; };
    expect(await line()).toEqual(['emergency.saveFailedOnCard', true]);
    // the card cannot be checked: the saved copy, Try again and no "Edit card"
    w.answerWith = 'failed'; remount(); await open(w, 'p-a');
    expect(await line()).toEqual(['emergency.saveFailedNoEdit', false]);
    w.saved = false; remount(); await open(w, 'p-a');
    expect(await line()).toEqual(['emergency.saveFailedNoEdit', false]);
    w.saved = true; w.online = false; remount(); await show(w);
    expect(await line()).toEqual(['emergency.saveFailedNoEdit', false]);
  });
  it('STORY-051 the same for a save that may not be saved', async () => {
    const w = world(); w.getDown = true; await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await back(w);
    w.saves[0]!('lost'); await later();
    expect((await drawn(w)).of('ec-save-problem')).toBe('emergency.saveUnsureOnCard');
    w.answerWith = 'failed'; remount(); await open(w, 'p-a');
    expect((await drawn(w)).of('ec-save-problem')).toBe('emergency.saveUnsureNoEdit');
  });
  for (const saved of [false, 'damaged'] as const) {
    it(`STORY-051 ${saved ? 'a damaged' : 'no'} copy: the error with Try again`, async () => {
      const w = world(); w.saved = saved; w.answerWith = 'failed';
      await open(w, 'p-a');
      expect(await view(w)).toMatchObject({ card: null, status: 'failed' });
      const d = await drawn(w);
      expect(d.all).toContain('common.loadFailed');
      expect(d.ids).toContain('ec-retry');
    });
  }
  it('STORY-051 accepted values newer than the copy win over it', async () => {
    const w = world(); w.syncFails = true;
    await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await show(w);
    w.answerWith = 'failed'; w.saves[0]!(); await later();
    expect(await view(w)).toMatchObject({ card: card('New'), updatedAt: null, status: 'online' });
  });
  it('STORY-051 a refused session or a removed member (401, 403) does not keep the card', async () => {
    const w = world(); w.answerWith = 'refused';
    await open(w, 'p-a');
    expect(await view(w)).toMatchObject({ card: null, status: 'failed', canEdit: false });
  });
  it('STORY-051 refused after a save: not the saved values either', async () => {
    const w = world(); w.syncFails = true;
    await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('New'));
    await show(w);
    w.answerWith = 'refused'; w.saves[0]!(); await later();
    expect(await view(w)).toMatchObject({ card: null, status: 'failed' });
  });
  it('STORY-051 no token to hand (it could not be refreshed): nothing is sent and the saved card stays', async () => {
    const w = world(); w.noToken = true;
    await show(w); await later();
    // no account without a token, so the list is the one on the phone: one card, opened at once
    expect(await view(w)).toMatchObject({ card: card('Old'), status: 'unchecked' });
    expect(w.reads).toBe(0);
  });
});

describe('STORY-051 a kept draft never writes over a newer card without a choice', () => {
  const settle = async (w: World) => { await show(w); await later(); await show(w); };
  const theirs = (w: World) => { w.server = card('Theirs'); w.version = '2026-01-02T00:00:00Z'; };
  async function keepDraft(w: World) {
    await open(w, 'p-a'); await edit(w); await type(w, 'Mine');
    (await editor(w))!['onTyping']({ allergies: '', conditions: '', medicines: '' });
    await back(w);
  }
  const save = async (w: World) => { (await editor(w))!['onSave']((await editor(w))!['draft']); await settle(w); };

  it('STORY-051 reopened after someone changed the card: the notice, what was typed, and nothing sent', async () => {
    const w = world(); await keepDraft(w); theirs(w);
    remount(); await open(w, 'p-a'); await edit(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: ['allergies'] }, draft: card('Mine') });
    expect(w.sent).toEqual([]);
  });
  it('STORY-051 Save finds the card changed: nothing is written over it; See the new card, and Edit brings the notice back', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Mine'); theirs(w);
    await save(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: ['allergies'] }, draft: card('Mine'), status: 'idle' });
    expect(w.saves).toHaveLength(0);
    (await editor(w))!['onSeeNew']();
    await settle(w);
    expect(await view(w)).toMatchObject({ card: card('Theirs'), saveProblem: 'changed' });
    const line = EmergencyCardView((await view(w)) as never);
    expect(JSON.stringify(line)).toContain('emergency.saveChangedOnCard');
    await edit(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: ['allergies'] }, draft: card('Mine') });
  });
  it('STORY-051 Delete what I typed: the form shows the newer card', async () => {
    const w = world(); await keepDraft(w); theirs(w);
    remount(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onDiscardTyped']();
    expect(await editor(w)).toMatchObject({ changed: undefined, draft: undefined, card: card('Theirs') });
  });
  it('STORY-051 Save over the new card names the newer version, and ends the draft', async () => {
    const w = world(); await keepDraft(w); theirs(w);
    remount(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('Mine'));
    await settle(w);
    expect(w.sent).toEqual(['2026-01-02T00:00:00Z']);
    w.saves[0]!(); await settle(w);
    expect(await editor(w)).toBeNull();
  });
  it('STORY-051 Save over that fails keeps the notice; one that finds the card moved again shows the notice again', async () => {
    const w = world(); await keepDraft(w); theirs(w);
    remount(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onSave'](card('Mine'));
    await settle(w);
    w.saves[0]!({ code: '23514' }); await settle(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: ['allergies'] }, status: 'failed' });
    w.server = card('Third'); w.version = '2026-01-03T00:00:00Z';
    await save(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: ['allergies'] }, status: 'idle' });
    (await editor(w))!['onDiscardTyped']();
    expect((await editor(w))!['card']).toEqual(card('Third'));
  });
  it('STORY-051 the same content under a new version: saved without a notice', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Mine'); w.version = '2026-01-02T00:00:00Z';
    await save(w);
    expect(w.sent).toEqual(['2026-01-01T00:00:01Z', '2026-01-02T00:00:00Z']);
    w.saves[0]!(); await settle(w);
    expect(await editor(w)).toBeNull();
  });
  it('STORY-051 only what was changed is saved: a newer allergy is not put back, and the form shows it before the save', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w);
    const mine = { ...card('Old'), medicines: ['Mine'] };
    (await editor(w))!['onChange'](mine);
    theirs(w);
    await save(w);
    expect(await editor(w)).toMatchObject({ changed: { conflicts: [], card: card('Theirs') }, draft: { ...card('Theirs'), medicines: ['Mine'] } });
    await save(w);
    expect(w.sent.at(-1)).toBe('2026-01-02T00:00:00Z');
    expect(w.rows.at(-1)).toMatchObject({ allergies: ['Theirs'], medicines: ['Mine'] });
  });
});

describe('STORY-051 Cancel and "Delete what I typed" can be undone (Android)', () => {
  const snack = async (w: World) => one(w, 'TypedUndo');

  it('STORY-051 Cancel closes at once and offers Undo, which brings everything typed back', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onCancel']();
    expect(await editor(w)).toBeNull();
    (await snack(w))!['onUndo']();
    expect(await editor(w)).toMatchObject({ draft: card('Penicillin'), typing: TYPING });
    // TalkBack goes to the form's title when it is drawn, once
    const title = async () => all(await show(w), 'Text').find((e) => e.props['testID'] === 'ec-title')!.props['ref'] as (node: string) => void;
    runner.focused.length = 0;
    (await title())('the title'); (await title())('the title again');
    expect(runner.focused).toEqual(['the title']);
    expect(await snack(w)).toBeNull();
  });
  it('STORY-051 nothing typed: no snackbar', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w);
    (await editor(w))!['onCancel']();
    expect(await snack(w)).toBeNull();
  });
  it('STORY-051 the snackbar ending, or going to another person, forgets it', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onCancel']();
    (await snack(w))!['onDismiss']();
    expect(await snack(w)).toBeNull();
    await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onCancel']();
    await show(w);
    await back(w);
    await open(w, 'p-b');
    expect(await snack(w)).toBeNull();
  });
  it('STORY-051 the server refuses the card while "Undo" is up: nothing typed can be brought back', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onCancel']();
    expect(await snack(w)).not.toBeNull();
    w.answerWith = 'refused';
    w.online = false; await show(w); w.online = true; await show(w); await later();
    expect(await snack(w)).toBeNull();
  });
  it('STORY-051 after a save with no answer, Cancel offers no Undo', async () => {
    const w = world(); w.getDown = true; await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    (await editor(w))!['onSave'](card('Penicillin'));
    await show(w);
    w.saves[0]!('lost'); await later();
    expect((await editor(w))!['status']).toBe('unsure');
    (await editor(w))!['onCancel']();
    expect(await snack(w)).toBeNull();
  });
  it('STORY-051 "Delete what I typed": the new card in the form, and Undo puts the draft and the notice back', async () => {
    const w = world(); await open(w, 'p-a'); await edit(w); await type(w, 'Penicillin');
    w.version = '2026-01-01T00:00:09Z'; w.server = card('Theirs');
    (await editor(w))!['onSave'](card('Penicillin'));
    await show(w); await later();
    expect((await editor(w))!['changed']).toBeDefined();
    runner.focused.length = 0;
    (await editor(w))!['onDiscardTyped']();
    expect((await editor(w))!['changed']).toBeUndefined();
    // TalkBack goes to the form's title: the button pressed is gone
    (all(await show(w), 'Text').find((e) => e.props['testID'] === 'ec-title')!.props['ref'] as (node: string) => void)('the title');
    expect(runner.focused).toEqual(['the title']);
    (await snack(w))!['onUndo']();
    expect(await editor(w)).toMatchObject({ draft: expect.objectContaining({ allergies: ['Penicillin'] }), changed: expect.anything() });
  });
});
