// STORY-072 AC2 and AC4 (and the offline and error edge cases): the look of the app is chosen once, applied at once, saved on the account, and read back
// on another device. Contract: packages/core/src/ui-mode.ts, docs/testing/SLICE4_ACCEPTANCE.md section S4-1.
//   createUiMode(port): { state(), load(), choose(mode), retry(), subscribe(fn) }
//   port.read(): Promise<{ mode, chosen } | null>   (null = could not be read)      port.write(mode): Promise<boolean>   (false or a throw = not saved)
//   state(): { mode, chosen, status: 'loading' | 'ready' | 'error', sync: 'saved' | 'pending', needsSetup }
//   needsSetup is true only when the account was read and has not chosen yet (the setup step CM-1 is due); never while loading or after a read error.
import { describe, expect, it } from 'vitest';
import { createUiMode, type UiMode, type UiModePort } from '../src/index.ts';

const deferred = <T>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; };
function fakePort(initial: { mode: UiMode; chosen: boolean } | null = { mode: 'standard', chosen: false }) {
  const writes: UiMode[] = [];
  let reads = 0;
  let nextWrite: () => Promise<boolean> = async () => true;
  const port: UiModePort = {
    read: async () => { reads++; return initial; },
    write: (m) => { writes.push(m); return nextWrite(); },
  };
  return { port, writes, reads: () => reads, onWrite: (f: () => Promise<boolean>) => { nextWrite = f; } };
}

describe('STORY-072 the look preference', () => {
  it('STORY-072 AC1 an account that has not chosen needs the setup step, but only once it has been read', async () => {
    const f = fakePort({ mode: 'standard', chosen: false });
    const ui = createUiMode(f.port);
    expect(ui.state().needsSetup, 'before the read nothing is known, so no setup step').toBe(false);
    expect(ui.state().status).toBe('loading');
    await ui.load();
    expect(ui.state()).toMatchObject({ status: 'ready', mode: 'standard', chosen: false, needsSetup: true });
  });

  it('STORY-072 AC1 a read that fails does not trap the person in setup and does not guess a mode', async () => {
    const ui = createUiMode(fakePort(null).port);
    await ui.load();
    expect(ui.state()).toMatchObject({ status: 'error', needsSetup: false, mode: 'standard' });
  });

  it('STORY-072 AC2 a choice is applied at once, before the server has answered, and saved afterwards', async () => {
    const f = fakePort();
    const slow = deferred<boolean>();
    f.onWrite(() => slow.promise);
    const ui = createUiMode(f.port);
    await ui.load();
    const done = ui.choose('calm');
    expect(ui.state()).toMatchObject({ mode: 'calm', chosen: true, needsSetup: false, sync: 'pending' });
    expect(f.writes).toEqual(['calm']);
    slow.resolve(true);
    await done;
    expect(ui.state()).toMatchObject({ mode: 'calm', sync: 'saved' });
  });

  it('STORY-072 AC2 subscribers hear about the change as it is applied, so the screen can swap its layout without a reload', async () => {
    const ui = createUiMode(fakePort().port);
    await ui.load();
    const seen: string[] = [];
    const off = ui.subscribe(() => seen.push(ui.state().mode));
    await ui.choose('calm');
    expect(seen[0]).toBe('calm');
    off();
    const n = seen.length;
    await ui.choose('standard');
    expect(seen.length, 'an unsubscribed listener hears nothing').toBe(n);
  });

  it('STORY-072 AC3 switching back and forth changes the mode each time, in order, with one read and no second load', async () => {
    const f = fakePort({ mode: 'calm', chosen: true });
    const ui = createUiMode(f.port);
    await ui.load();
    await ui.choose('standard');
    expect(ui.state().mode).toBe('standard');
    await ui.choose('calm');
    expect(ui.state().mode).toBe('calm');
    expect(f.writes).toEqual(['standard', 'calm']);
    expect(f.reads()).toBe(1);
  });

  it('STORY-072 error edge: a failed save still applies the mode locally and says the save is pending; a retry writes it', async () => {
    const f = fakePort();
    f.onWrite(async () => false);
    const ui = createUiMode(f.port);
    await ui.load();
    await ui.choose('calm');
    expect(ui.state()).toMatchObject({ mode: 'calm', chosen: true, sync: 'pending' });
    f.onWrite(async () => true);
    await ui.retry();
    expect(f.writes).toEqual(['calm', 'calm']);
    expect(ui.state()).toMatchObject({ mode: 'calm', sync: 'saved' });
  });

  it('STORY-072 offline edge: a write that throws (no network) is the same as a failed save, and nothing is thrown at the caller', async () => {
    const f = fakePort();
    f.onWrite(async () => { throw new Error('offline'); });
    const ui = createUiMode(f.port);
    await ui.load();
    await expect(ui.choose('calm')).resolves.toBeUndefined();
    expect(ui.state()).toMatchObject({ mode: 'calm', sync: 'pending' });
  });

  it('STORY-072 offline edge: after several offline switches only the last one is sent when the connection returns', async () => {
    const f = fakePort();
    f.onWrite(async () => false);
    const ui = createUiMode(f.port);
    await ui.load();
    await ui.choose('calm');
    await ui.choose('standard');
    f.writes.length = 0;
    f.onWrite(async () => true);
    await ui.retry();
    expect(f.writes).toEqual(['standard']);
    expect(ui.state()).toMatchObject({ mode: 'standard', sync: 'saved' });
  });

  it('STORY-072 a slow save of an older choice never overwrites a newer one', async () => {
    const f = fakePort();
    const first = deferred<boolean>();
    f.onWrite(() => first.promise);
    const ui = createUiMode(f.port);
    await ui.load();
    const a = ui.choose('calm');
    f.onWrite(async () => true);
    const b = ui.choose('standard');
    first.resolve(true);
    await Promise.all([a, b]);
    expect(ui.state().mode).toBe('standard');
    expect(f.writes[f.writes.length - 1]).toBe('standard');
    expect(ui.state().sync).toBe('saved');
  });

  it('STORY-072 AC4 another device that reads the saved account gets the same mode and does not ask again', async () => {
    const phone = fakePort();
    const phoneUi = createUiMode(phone.port);
    await phoneUi.load();
    await phoneUi.choose('calm');
    const laptop = createUiMode(fakePort({ mode: phone.writes.at(-1)!, chosen: true }).port);
    await laptop.load();
    expect(laptop.state()).toMatchObject({ mode: 'calm', chosen: true, needsSetup: false, status: 'ready' });
  });

  it('STORY-072 AC6 (client side) anything other than the two modes is refused before it is sent and changes nothing', async () => {
    const f = fakePort({ mode: 'standard', chosen: true });
    const ui = createUiMode(f.port);
    await ui.load();
    await expect(ui.choose('purple' as UiMode)).rejects.toThrow();
    await expect(ui.choose('' as UiMode)).rejects.toThrow();
    expect(f.writes).toEqual([]);
    expect(ui.state().mode).toBe('standard');
  });
});
