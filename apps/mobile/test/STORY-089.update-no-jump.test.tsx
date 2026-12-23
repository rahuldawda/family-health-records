// STORY-089 (developer): a banner that would appear while Home is already on screen waits, so that it cannot move a button under a finger.
import { describe, expect, it, vi } from 'vitest';
import type { UpdateCheck, UpdateOffer } from '@fhr/core';

const react = vi.hoisted(() => ({ effects: [] as Array<() => unknown> }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useEffect: (f: () => unknown) => { react.effects.push(f); }, useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));
vi.mock('react-native', () => ({ Linking: {}, Pressable: 'Pressable', Text: 'Text', View: 'View' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}) }));

const { createUpdateStore, updateStore } = await import('../src/update/store.ts');
const { UpdateSlot } = await import('../src/update/UpdateSlot.tsx');

const at = (version: string): UpdateOffer => ({ version, downloadUrl: `https://example.test/${version}` });
const none = { offer: null, available: null };
const fake = (found: UpdateOffer | null, saved: UpdateOffer | null = null, answer: Promise<unknown> = Promise.resolve()): UpdateCheck => ({
  saved: async () => (saved ? { offer: saved, available: saved } : none),
  latest: async () => { await answer; return found; },
  check: async () => { await answer; return found; },
  dismiss: async () => {},
});
const found = async (store: ReturnType<typeof createUpdateStore>, offer: UpdateOffer | null) => { store.attach(fake(offer)); await store.refresh(); };

describe('STORY-089 AC3 no jump on Home', () => {
  it('STORY-089 AC3 found before Home is drawn: there from the first drawing', async () => {
    const store = createUpdateStore();
    await found(store, at('1.4.0'));
    expect(store.view().offer).toEqual(at('1.4.0'));
  });
  it('STORY-089 AC3 found while Home is on screen: kept back until Home is opened again', async () => {
    const store = createUpdateStore();
    const leave = store.homeShown();
    await found(store, at('1.4.0'));
    expect(store.view().offer).toBeNull();
    expect(store.view().available).toEqual(at('1.4.0')); // About has no button below it to move
    leave();
    expect(store.view().offer).toEqual(at('1.4.0'));
  });
  it('STORY-089 AC3 or until the app comes to the front', async () => {
    const store = createUpdateStore();
    store.homeShown();
    await found(store, at('1.4.0'));
    store.reveal();
    expect(store.view().offer).toEqual(at('1.4.0'));
  });
  it('STORY-089 AC3 a saved answer is shown before GitHub has answered', async () => {
    const store = createUpdateStore();
    let answer = () => {};
    store.attach(fake(at('1.4.0'), at('1.4.0'), new Promise<void>((r) => { answer = r; })));
    const done = store.refresh();
    await vi.waitFor(() => expect(store.view().offer).toEqual(at('1.4.0')));
    answer();
    await done;
  });
  it('STORY-089 AC4 an offer that is gone leaves at once, and one kept back is not shown later', async () => {
    const store = createUpdateStore();
    await found(store, at('1.4.0'));
    const leave = store.homeShown();
    await found(store, null);
    expect(store.view().offer).toBeNull();
    await found(store, at('1.5.0'));
    await found(store, null);
    leave();
    expect(store.view().offer).toBeNull();
  });
  it('STORY-089 AC3 the Home banner tells the store it is on screen, also while it draws nothing; About does not', () => {
    const shown = vi.spyOn(updateStore, 'homeShown');
    UpdateSlot({ place: 'about' });
    react.effects.splice(0).forEach((f) => f());
    expect(shown).not.toHaveBeenCalled();
    UpdateSlot({});
    react.effects.splice(0).forEach((f) => f());
    expect(shown).toHaveBeenCalledTimes(1);
  });
});
