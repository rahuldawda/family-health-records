// STORY-073, STORY-051 AC3, STORY-089: the app and the update check both watch the connection. In @react-native-community/netinfo 12.0.1 every configure() stops the listeners added before it
// (src/index.ts), so setting it up again for the second watcher left the app deaf: after a start without a network, Home never came back when the network did (Android run of 23 Dec 2026).
import { beforeEach, describe, expect, it, vi } from 'vitest';

type State = { isConnected: boolean | null };
const lib = vi.hoisted(() => ({ listeners: new Set<(s: { isConnected: boolean | null }) => void>(), configured: 0, failNext: false }));
vi.mock('@react-native-community/netinfo', () => ({
  default: {
    configure: () => { if (lib.failNext) { lib.failNext = false; throw new Error('native module missing'); } lib.configured += 1; lib.listeners.clear(); },
    addEventListener: (l: (s: State) => void) => { lib.listeners.add(l); l({ isConnected: true }); return () => { lib.listeners.delete(l); }; },
  },
}));
const emit = (isConnected: boolean) => { for (const l of lib.listeners) l({ isConnected }); };
const load = async () => { vi.resetModules(); return import('../src/online.ts'); };

beforeEach(() => { lib.listeners.clear(); lib.configured = 0; lib.failNext = false; });

describe('STORY-073 two watchers of the connection (mobile)', () => {
  it('STORY-073 STORY-051 a second watcher does not silence the first: both hear the network go and come back', async () => {
    const { watchOnline } = await load();
    const app: boolean[] = []; const update: boolean[] = [];
    watchOnline((o) => app.push(o));
    watchOnline((o) => update.push(o));
    emit(false); emit(true);
    expect(app).toEqual([true, false, true]);
    expect(update).toEqual([true, false, true]);
    expect(lib.configured, 'the library is set up once').toBe(1);
  });

  it('STORY-073 a watcher that stops and starts again (a new language, a new mount) leaves the other one listening', async () => {
    const { watchOnline } = await load();
    const app: boolean[] = [];
    watchOnline((o) => app.push(o));
    watchOnline(() => {})();
    watchOnline(() => {});
    emit(false);
    expect(app).toEqual([true, false]);
  });

  it('STORY-073 a set-up that failed is tried again by the next watcher', async () => {
    const { watchOnline } = await load();
    lib.failNext = true;
    const first: boolean[] = [];
    watchOnline((o) => first.push(o));
    expect(first).toEqual([]);
    const second: boolean[] = [];
    watchOnline((o) => second.push(o));
    emit(false);
    expect(second).toEqual([true, false]);
  });
});
