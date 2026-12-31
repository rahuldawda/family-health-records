// STORY-087 AC11 (mobile): the app tells the server that a family export was saved: after the file is complete, only then, and only for the owner's family export. It does not wait for the answer, and the
// finished file is the person's: leaving the screen does not delete it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportFlow } = await import('../src/ExportFlow.tsx');

const tick = () => new Promise((r) => setTimeout(r, 0));
const PROFILE = '00000000-0000-4000-8000-000000000002';
const DOC = { id: '00000000-0000-4000-8000-000000000003', profile_id: PROFILE, uploaded_by: 'a', doc_type: 'lab_report', doc_date: null, mime_type: 'application/pdf', deleted_at: null };
function world(scope: 'mine' | 'family', o: { fails?: boolean; noLinks?: boolean; hold?: Promise<void>; breaks?: boolean; holdNote?: Promise<void>; answer?: () => Promise<boolean> } = {}) {
  const events: string[] = [];
  const saf = { pickDirectory: async () => ({ createFile: () => ({
    uri: 'content://picked/document/primary%3ADownload%2Fa.zip', delete: () => { events.push('deleted'); },
    open: () => ({ writeBytes: async () => { if (o.fails) throw new Error('ENOSPC'); }, close: () => { events.push('closed'); } }),
  }) }) };
  const source = () => ({
    source: {
      me: async () => ({ accountId: 'a', role: 'owner', groupId: 'g', ownProfileId: PROFILE, displayName: '', email: '' }),
      profiles: async () => [{ id: PROFILE, group_id: 'g', full_name: 'Asha' }], documents: async () => [DOC], labValues: async () => [], activity: async () => [], fileLink: async () => (o.noLinks ? null : 'u'),
    },
    openFile: async () => (async function* () { await o.hold; if (o.breaks) throw new Error('reset'); yield new Uint8Array([1]); })(), lastFamilyExport: async () => null,
  });
  const family = { recordExport: async () => { events.push('started'); return true; }, recordExportSaved: async (t: string) => { events.push(`told ${t}`); return o.answer ? o.answer() : true; } };
  const note = { read: async () => null, write: async () => {}, clear: async () => { await o.holdNote; } };
  const backRef = { current: null as null | (() => boolean) };
  const props = { scope, source: source as never, family: family as never, token: async () => 't', saf: saf as never, note, backRef, onBack: () => { events.push('back'); } };
  const screen = async () => all(await runner.current!.settle(ExportFlow, props), 'ExportScreen')[0]!.props;
  const asking = async () => all(await runner.current!.settle(ExportFlow, props), 'Button').some((b) => b.props['testID'] === 'export-stop-yes');
  return { events, screen, backRef, asking, run: async () => { (await screen())['onStart'](); for (let i = 0; i < 30; i++) await tick(); } };
}
beforeEach(() => { runner.current!.reset(); vi.spyOn(console, 'info').mockImplementation(() => undefined); });

describe('STORY-087 AC11 the server is told that the family export was saved (mobile)', () => {
  it('STORY-087 AC11 after the file is complete', async () => {
    const w = world('family'); await w.run();
    expect(w.events).toEqual(['started', 'closed', 'told t']);
    expect((await w.screen())['view']).toMatchObject({ k: 'done' });
  });
  it('STORY-087 AC11 not when the export failed', async () => {
    const w = world('family', { fails: true }); await w.run();
    expect(w.events).toContain('started'); expect(w.events).not.toContain('told t');
    expect((await w.screen())['view']).toMatchObject({ k: 'failed' });
  });
  it('STORY-087 AC11 not when no report could be added: the file is saved, and it is not a copy', async () => {
    const w = world('family', { noLinks: true }); await w.run();
    expect(w.events).toEqual(['started', 'closed']);
    expect(await w.screen()).toMatchObject({ view: { k: 'done', files: 0, missing: 1 }, lastExport: null });
  });
  it('STORY-087 AC11 not when the person leaves before the file is complete', async () => {
    let go!: () => void; const hold = new Promise<void>((r) => { go = r; });
    const w = world('family', { hold }); await w.run();
    runner.current!.unmount(); go(); for (let i = 0; i < 30; i++) await tick();
    expect(w.events).toContain('started'); expect(w.events).not.toContain('told t'); expect(w.events).toContain('deleted');
  });
  it('STORY-087 AC11 leaving at the very moment the file is complete does not delete it', async () => {
    const w = world('family', { holdNote: new Promise(() => {}) }); await w.run();
    expect(w.events).toContain('closed');
    runner.current!.unmount(); for (let i = 0; i < 5; i++) await tick();
    expect(w.events).not.toContain('deleted');
  });
  it('STORY-087 AC11 a file that is complete closes the question "Stop making your file?"', async () => {
    let go!: () => void; const hold = new Promise<void>((r) => { go = r; });
    const w = world('family', { hold }); await w.run(); await w.screen();
    expect(w.backRef.current!()).toBe(true); expect(await w.asking()).toBe(true);
    go(); for (let i = 0; i < 30; i++) await tick();
    expect(await w.asking()).toBe(false);
    expect((await w.screen())['view']).toMatchObject({ k: 'done' });
  });
  it('STORY-087 an export that fails behind the question "Stop making your file?" closes it, and the reason shows', async () => {
    let go!: () => void; const hold = new Promise<void>((r) => { go = r; });
    const w = world('family', { hold, breaks: true }); await w.run(); await w.screen();
    expect(w.backRef.current!()).toBe(true); expect(await w.asking()).toBe(true);
    go(); for (let i = 0; i < 30; i++) await tick();
    expect(await w.asking()).toBe(false);
    expect((await w.screen())['view']).toMatchObject({ k: 'failed' });
  });
  it('STORY-087 AC11 not for "Download my data"', async () => {
    const w = world('mine'); await w.run();
    expect(w.events).toEqual(['closed']);
  });
  it.each([['says no', async () => false], ['fails', async () => { throw new Error('x'); }], ['never answers', () => new Promise<boolean>(() => {})]])('STORY-087 AC11 a server that %s takes nothing back: "Saved", and leaving keeps the file', async (_n, answer) => {
    const w = world('family', { answer }); await w.run();
    expect((await w.screen())['view']).toMatchObject({ k: 'done' });
    runner.current!.unmount(); for (let i = 0; i < 5; i++) await tick();
    expect(w.events).not.toContain('deleted');
  });
});
