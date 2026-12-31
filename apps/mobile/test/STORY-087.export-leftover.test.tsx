// STORY-087 (security review E1 to E5): a half file is never left without a word, Stop stops at any moment, and the export does not outlive its screen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', async (original) => {
  const i18n = (await import('@fhr/i18n')).createI18n({ locale: 'en-IN' }).instance;
  return { ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t.bind(i18n) }) };
});
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportFlow } = await import('../src/ExportFlow.tsx');
const { ExportLeftoverNotice } = await import('../src/ExportLeftoverNotice.tsx');
const { createSafSink } = await import('../src/export-sink.ts');
const { ExportScreen } = await import('../src/ExportScreen.tsx');

const tick = () => new Promise((r) => setTimeout(r, 0));
const gate = () => { let open!: () => void; const wait = new Promise<void>((r) => { open = r; }); return { wait, open }; };
const PROFILE = '00000000-0000-4000-8000-000000000002';
const DOC = { id: '00000000-0000-4000-8000-000000000003', profile_id: PROFILE, uploaded_by: 'a', doc_type: 'lab_report', doc_date: null, mime_type: 'application/pdf', deleted_at: null };

interface Hold { me?: ReturnType<typeof gate>; file?: ReturnType<typeof gate>; picker?: ReturnType<typeof gate>; link?: ReturnType<typeof gate> }
function world(o: { fail?: 'write' | 'close'; keeps?: boolean; opaque?: boolean; numbered?: boolean; hold?: Hold } = {}) {
  const hold = o.hold ?? {};
  const disk = { file: false, bytes: 0, picks: 0, deletes: 0, note: null as string | null, noteAtFirstByte: undefined as string | null | undefined };
  const saf = {
    pickDirectory: async () => {
      disk.picks += 1;
      await hold.picker?.wait;
      return {
        createFile: (name: string) => {
          disk.file = true;
          return {
            uri: o.opaque ? 'content://drive/document/acc%3D1%3Bdoc%3D42' : `content://picked/document/primary%3ADownload%2F${encodeURIComponent(o.numbered ? name.replace('.zip', ' (1).zip') : name)}`,
            open: () => ({
              writeBytes: async (b: Uint8Array) => { if (disk.noteAtFirstByte === undefined) disk.noteAtFirstByte = disk.note; if (o.fail === 'write') throw new Error('ENOSPC'); disk.bytes += b.length; },
              close: () => { if (o.fail === 'close') throw new Error('EIO'); },
            }),
            delete: () => { disk.deletes += 1; if (o.keeps) throw new Error('UnableToDelete'); disk.file = false; },
          };
        },
      };
    },
  };
  const note = { read: async () => disk.note, write: async (name: string) => { disk.note = name; }, clear: async () => { disk.note = null; } };
  const reads = { me: hold.me?.wait ?? Promise.resolve(), file: hold.file?.wait ?? Promise.resolve() };
  const source = () => ({
    source: {
      me: async () => { await reads.me; return { accountId: 'a', role: 'member', groupId: 'g', ownProfileId: PROFILE, displayName: '', email: '' }; },
      profiles: async () => [{ id: PROFILE, group_id: 'g', full_name: 'Asha' }],
      documents: async () => [DOC], labValues: async () => [], activity: async () => [], fileLink: async () => { if (!hold.link) return 'u'; await hold.link.wait; return null; }, // held: the link comes late, and the report cannot be added
    },
    openFile: async () => (async function* () { await reads.file; yield new Uint8Array([1]); })(),
    lastFamilyExport: async () => null,
  });
  const onBack = vi.fn();
  const backRef = { current: null as null | (() => boolean) };
  const props = { scope: 'mine' as const, source: source as never, family: {} as never, token: async () => 't', saf: saf as never, note, backRef, onBack };
  const draw = () => runner.current!.settle(ExportFlow, props);
  const screen = async () => all(await draw(), 'ExportScreen')[0]!.props;
  const start = async () => { (await screen())['onStart'](); for (let i = 0; i < 5; i++) await tick(); };
  const stop = async () => {
    expect(backRef.current!()).toBe(true);
    all(await draw(), 'Button').find((b) => b.props['testID'] === 'export-stop-yes')!.props['onPress']();
    for (let i = 0; i < 5; i++) await tick();
  };
  const done = async () => { for (let i = 0; i < 20; i++) await tick(); return (await screen())['view']; };
  return { disk, saf, note, onBack, backRef, draw, screen, start, stop, done };
}
const NAME = /^family-health-records-mine-\d{4}-\d{2}-\d{2}-\d{6}\.zip$/;

beforeEach(() => { runner.current!.reset(); vi.spyOn(console, 'info').mockImplementation(() => undefined); });

describe('STORY-087 E1 the half file could not be removed', () => {
  it('STORY-087 a failed export names the file that is left', async () => {
    const w = world({ fail: 'write', keeps: true });
    await w.draw(); await w.start();
    expect(await w.done()).toMatchObject({ k: 'failed', leftover: { file: expect.stringMatching(NAME), stopped: false } });
  });
  it('STORY-087 a failed export whose file is gone says no such thing', async () => {
    const w = world({ fail: 'write' });
    await w.draw(); await w.start();
    expect(await w.done()).toEqual({ k: 'failed', code: 'failed' });
    expect(w.disk.note).toBeNull();
  });
  it('STORY-087 Stop stays on the screen and names the file that is left', async () => {
    const file = gate();
    const w = world({ keeps: true, hold: { file } });
    await w.draw(); await w.start(); await w.stop();
    file.open();
    expect(await w.done()).toMatchObject({ k: 'failed', leftover: { file: expect.stringMatching(NAME), stopped: true } });
    expect(w.onBack).not.toHaveBeenCalled();
  });
  it('STORY-087 after Stop, what the export still reports does not bring "working" back over the name of the file', async () => {
    const link = gate();
    const w = world({ keeps: true, hold: { link } });
    await w.draw(); await w.start(); for (let i = 0; i < 20; i++) await tick();
    expect((await w.screen())['view']).toMatchObject({ k: 'running', total: 1 });
    await w.stop();
    expect((await w.screen())['view']).toMatchObject({ k: 'failed', leftover: { stopped: true } });
    expect(w.backRef.current!()).toBe(false); // Back leaves: there is nothing more to stop
    link.open();
    expect(await w.done()).toMatchObject({ k: 'failed', leftover: { file: expect.stringMatching(NAME), stopped: true } });
  });
  it('STORY-087 Stop leaves the screen when the file is gone', async () => {
    const file = gate();
    const w = world({ hold: { file } });
    await w.draw(); await w.start(); await w.stop();
    file.open(); await w.done();
    expect(w.onBack).toHaveBeenCalledOnce();
    expect(w.disk.file).toBe(false);
    expect(w.disk.note).toBeNull();
  });
});

describe('STORY-087 E1 the words (LOST-ANSWERS section 8)', () => {
  it.each([['numbered', / \(1\)\.zip$/], ['opaque', null]] as const)('STORY-087 the name is the one Android gave the file, or left out (%s)', async (kind, expected) => {
    const w = world({ fail: 'write', keeps: true, [kind]: true });
    await w.draw(); await w.start();
    const file = (await w.done())['leftover'].file;
    if (expected) expect(file).toMatch(expected); else expect(file).toBeNull();
    if (!expected) expect(w.disk.note).toBe('-');
  });
  const html = (leftover: { file: string | null; stopped: boolean }, code: 'failed' | 'unavailable' | 'owner_only' = 'failed') => renderToString(
    <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ExportScreen scope="mine" view={{ k: 'failed', code, leftover }} onStart={() => {}} onBack={() => {}} /></I18nextProvider>,
  );
  it('STORY-087 one notice of three lines, and never "Nothing was saved"', () => {
    const after = html({ file: 'a.zip', stopped: false }, 'unavailable');
    expect(after.match(/data-testid="export-error"/g)).toHaveLength(1);
    expect(after).toContain('We could not finish');
    expect(after).toContain('Part of your file may still be in the folder you chose. It can hold health records, so please delete it.');
    expect(after).toContain('File name: a.zip');
    expect(after).not.toContain('Nothing was saved');
    expect(html({ file: null, stopped: true })).toContain('Stopped');
    expect(html({ file: null, stopped: true })).not.toContain('File name');
    expect(html({ file: null, stopped: false }, 'owner_only')).toContain('Only the owner can export the whole family.');
  });
});

describe('STORY-087 E2 Stop before the file is made', () => {
  it('STORY-087 during the first reads: the folder picker never opens', async () => {
    const me = gate();
    const w = world({ hold: { me } });
    await w.draw(); await w.start(); await w.stop();
    me.open(); await w.done();
    expect(w.disk.picks).toBe(0);
  });
  it('STORY-087 while the folder picker is open: the new file is removed and nothing is written', async () => {
    const picker = gate();
    const w = world({ hold: { picker } });
    await w.draw(); await w.start(); await w.stop();
    picker.open(); await w.done();
    expect(w.disk).toMatchObject({ file: false, bytes: 0, note: null });
  });
});

describe('STORY-087 E3 the screen goes away (app lock, sign-out)', () => {
  it('STORY-087 the export stops and the half file is removed', async () => {
    const file = gate();
    const w = world({ hold: { file } });
    await w.draw(); await w.start();
    runner.current!.unmount();
    const written = w.disk.bytes;
    file.open(); for (let i = 0; i < 20; i++) await tick();
    expect(w.disk).toMatchObject({ file: false, bytes: written, note: null });
  });
  it('STORY-087 a half file that stays is noted for the next start', async () => {
    const file = gate();
    const w = world({ keeps: true, hold: { file } });
    await w.draw(); await w.start();
    runner.current!.unmount();
    file.open(); for (let i = 0; i < 20; i++) await tick();
    expect(w.disk.note).toMatch(NAME);
  });
  it('STORY-087 X1 a stopped export that ends late leaves the note of the next one alone', async () => {
    const file = gate();
    const w = world({ hold: { file } });
    await w.draw(); await w.start();
    runner.current!.unmount();
    for (let i = 0; i < 5; i++) await tick();
    await w.note.write('the-next-export.zip');
    file.open(); for (let i = 0; i < 20; i++) await tick();
    expect(w.disk.note).toBe('the-next-export.zip');
  });
});

describe('STORY-087 E4 the file cannot be closed', () => {
  it('STORY-087 does not say "Saved", and removes the file', async () => {
    const w = world({ fail: 'close' });
    await w.draw(); await w.start();
    expect(await w.done()).toEqual({ k: 'failed', code: 'failed' });
    expect(w.disk.file).toBe(false);
  });
  it('STORY-087 a delete that failed is tried again', async () => {
    let fails = 1; let tries = 0;
    const sink = await createSafSink({ pickDirectory: async () => ({ createFile: () => ({ open: () => ({ writeBytes: async () => {}, close: () => {} }), delete: () => { tries += 1; if (fails-- > 0) throw new Error('busy'); } }) }) }, 'a.zip');
    if (sink.k !== 'ready') throw new Error('not ready');
    await sink.writer.abort();
    expect(sink.writer.leftover()).toBe(true);
    await sink.writer.abort();
    await sink.writer.abort();
    expect(sink.writer.leftover()).toBe(false);
    expect(tries).toBe(2);
  });
});

describe('STORY-087 E5 Android ends the app during an export', () => {
  it('STORY-087 the file name is noted before the first byte and cleared when the file is whole', async () => {
    const w = world();
    await w.draw(); await w.start();
    expect((await w.done())['k']).toBe('done');
    expect(w.disk.noteAtFirstByte).toMatch(NAME);
    expect(w.disk.note).toBeNull();
  });
  it('STORY-087 at the next start the note is shown until OK', async () => {
    const w = world();
    w.disk.note = 'family-health-records-mine-2026-12-23.zip';
    const props = { note: w.note, show: true };
    const draw = () => runner.current!.settle(ExportLeftoverNotice, props);
    const tree = await draw();
    expect(all(tree, 'Body').map((b) => b.props['testID'])).toContain('export-leftover-notice');
    // a heading says what the lines are about, and TalkBack starts on it
    expect(all(tree, 'Heading').map((x) => x.props)).toEqual([expect.objectContaining({ testID: 'export-leftover-title', focus: true, children: 'Your download did not finish' })]);
    all(tree, 'Button')[0]!.props['onPress']();
    expect(await draw()).toBeNull();
    expect(w.disk.note).toBeNull();
  });
  it('STORY-087 nothing is shown while locked or with no note', async () => {
    const w = world();
    expect(await runner.current!.settle(ExportLeftoverNotice, { note: w.note, show: true })).toBeNull();
    runner.current!.reset();
    w.disk.note = 'x.zip';
    expect(await runner.current!.settle(ExportLeftoverNotice, { note: w.note, show: false })).toBeNull();
  });
});
