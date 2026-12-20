// STORY-078 AC5: the JS side of the secure-window native module. Looked up on first call; a missing native module is a rejection (fail closed).
import { describe, expect, it, vi } from 'vitest';

// The module is loaded through a variable path so that tsconfig.node.json (scripts and tests only) does not pull expo's global types,
// which make NODE_ENV required in process.env and break the slice 1 script tests.
const MODULE = '../modules/fhr-secure-window/index.ts';
type Native = { setSecure(on: boolean): Promise<void> };
const load = async () => (await import(/* @vite-ignore */ MODULE)) as Native;

describe('STORY-078 secure window native binding', () => {
  it('STORY-078 AC5 setSecure passes the flag to the native module', async () => {
    vi.resetModules();
    const setSecure = vi.fn(async (_on: boolean) => {});
    vi.doMock('expo', () => ({ requireNativeModule: () => ({ setSecure }) }));
    const m = await load();
    await m.setSecure(true);
    await m.setSecure(false);
    expect(setSecure.mock.calls).toEqual([[true], [false]]);
  });

  it('STORY-078 AC5 a missing native module rejects, so enter() reports false and the screen stays blank', async () => {
    vi.resetModules();
    vi.doMock('expo', () => ({ requireNativeModule: () => { throw new Error('Cannot find native module'); } }));
    const m = await load();
    await expect(m.setSecure(true)).rejects.toThrow();
    const { createSecureWindow } = await import('../src/secure-window.ts');
    const w = createSecureWindow({ preventScreenCaptureAsync: () => m.setSecure(true), allowScreenCaptureAsync: () => m.setSecure(false) });
    expect(await w.enter()).toBe(false);
  });
});
