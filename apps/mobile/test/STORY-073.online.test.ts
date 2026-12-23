// STORY-073 (mobile): the connectivity source behind the Calm shell's offline banner. @react-native-community/netinfo is mocked.
// Unknown counts as online, a failed check never blocks the person, the library's HTTP probe is switched off, and nothing is logged.
import { resolve } from 'node:path';
import { getConfig } from '@expo/config';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Listener = (s: { isConnected: boolean | null }) => void;
const mock = vi.hoisted(() => ({ listeners: [] as Array<(s: { isConnected: boolean | null }) => void>, stop: vi.fn(), configure: vi.fn(), add: vi.fn() }));
vi.mock('@react-native-community/netinfo', () => ({ default: { configure: mock.configure, addEventListener: mock.add } }));
const { isOnline, watchOnline } = await import('../src/online.ts');

afterEach(() => { mock.configure.mockReset(); mock.add.mockReset(); mock.stop.mockReset(); });
const wire = () => mock.add.mockImplementation((l: Listener) => { l({ isConnected: true }); mock.listeners.push(l); return mock.stop; });

describe('STORY-073 offline signal (mobile)', () => {
  it('STORY-073 offline only when the phone says not connected; unknown (null or missing) counts as online', () => {
    expect(isOnline({ isConnected: false })).toBe(false);
    expect(isOnline({ isConnected: true })).toBe(true);
    expect(isOnline({ isConnected: null })).toBe(true);
    expect(isOnline({})).toBe(true);
  });

  it('STORY-073 watchOnline reports the current value, then each change, and stops on cleanup', () => {
    wire();
    const seen: boolean[] = [];
    const stop = watchOnline((o) => seen.push(o));
    const emit = mock.listeners[mock.listeners.length - 1]!;
    emit({ isConnected: false }); emit({ isConnected: null }); emit({ isConnected: true });
    expect(seen).toEqual([true, false, true, true]);
    stop();
    expect(mock.stop).toHaveBeenCalledTimes(1);
  });

  it('STORY-073 the library HTTP reachability probe is switched off, so the check makes no request of its own', async () => {
    wire();
    vi.resetModules(); // the library is set up once per app start
    const fresh = await import('../src/online.ts');
    fresh.watchOnline(() => {})();
    const cfg = mock.configure.mock.calls[0]![0] as { reachabilityShouldRun: () => boolean };
    expect(cfg.reachabilityShouldRun()).toBe(false);
  });

  it('STORY-073 a failing library never throws, never blocks and logs nothing', () => {
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mock.add.mockImplementation(() => { throw new Error('native module missing'); });
    const onChange = vi.fn();
    const stop = watchOnline(onChange);
    expect(() => stop()).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
    mock.add.mockImplementation(() => () => { throw new Error('x'); });
    expect(() => watchOnline(onChange)()).not.toThrow();
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });

  it('STORY-073 the manifest asks for ACCESS_NETWORK_STATE and blocks ACCESS_WIFI_STATE', () => {
    const { exp } = getConfig(resolve(import.meta.dirname, '..'), { skipSDKVersionRequirement: true });
    expect(exp.android?.permissions).toContain('android.permission.ACCESS_NETWORK_STATE');
    expect(exp.android?.blockedPermissions).not.toContain('android.permission.ACCESS_NETWORK_STATE');
    expect(exp.android?.blockedPermissions).toContain('android.permission.ACCESS_WIFI_STATE');
  });
});
