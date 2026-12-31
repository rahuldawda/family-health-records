// STORY-087 AC11 (web): the page tells the server that a family export was saved: after the file is saved, only then, and only for the owner's family export. The finished file is the person's:
// leaving the page does not throw it away, and a server that does not answer takes nothing back. The page does not wait for the answer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/router.ts', async (original) => ({ ...(await original<typeof import('../src/router.ts')>()), navigate: vi.fn() }));
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => true }));
vi.mock('../src/role.ts', () => ({ loadRole: async () => 'owner' }));
const events = vi.hoisted(() => [] as string[]);
const names = vi.hoisted(() => [] as string[]);
vi.mock('../src/export-sink.ts', async (original) => {
  const { createZipArchive } = await import('@fhr/core');
  return {
    ...(await original<typeof import('../src/export-sink.ts')>()),
    createBrowserSink: async (name: string) => { names.push(name); const zip = createZipArchive(() => {}); return { k: 'ready', save: () => { events.push('saved'); }, writer: { add: zip.add, close: zip.close, abort: async () => { events.push('thrown away'); } } }; },
  };
});
const { ExportPage } = await import('../src/ExportPage.tsx');

const tick = () => new Promise((r) => setTimeout(r, 0));
const PROFILE = '00000000-0000-4000-8000-000000000002';
const DOC = { id: '00000000-0000-4000-8000-000000000003', profile_id: PROFILE, uploaded_by: 'a', doc_type: 'lab_report', doc_date: null, mime_type: 'application/pdf', deleted_at: null };
function page(scope: 'mine' | 'family', o: { fails?: boolean; noLinks?: boolean; hold?: Promise<void>; answer?: () => Promise<boolean> } = {}) {
  const exportSource = () => ({
    source: {
      me: async () => ({ accountId: 'a', role: 'owner', groupId: 'g', ownProfileId: PROFILE, displayName: '', email: '' }),
      profiles: async () => [{ id: PROFILE, group_id: 'g', full_name: 'Asha' }], documents: async () => [DOC], labValues: async () => [], activity: async () => [],
      fileLink: async () => (o.noLinks ? null : 'u'),
    },
    openFile: async () => (async function* () { await o.hold; if (o.fails) throw new Error('disk full'); yield new Uint8Array([1]); })(),
    lastFamilyExport: async () => null,
  });
  const family = { recordExport: async () => { events.push('started'); return true; }, recordExportSaved: async (t: string) => { events.push(`told ${t}`); return o.answer ? o.answer() : true; } };
  const props = { s: { exportSource, family, manager: { getAccessToken: async () => 't' } } as never, scope };
  const screen = async () => all(await runner.current!.settle(ExportPage, props), 'ExportScreen')[0]!.props;
  return { screen, run: async () => { await screen(); for (let i = 0; i < 5; i++) await tick(); (await screen())['onStart'](); for (let i = 0; i < 30; i++) await tick(); } };
}
beforeEach(() => { runner.current!.reset(); events.length = 0; vi.spyOn(console, 'info').mockImplementation(() => undefined); vi.stubGlobal('location', { pathname: '/elsewhere' }); vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} }); });

describe('STORY-087 AC11 the server is told that the family export was saved (web)', () => {
  it('STORY-087 AC11 after the file is saved', async () => {
    const p = page('family'); await p.run();
    expect(events).toEqual(['started', 'saved', 'told t']);
    expect((await p.screen())['view']).toMatchObject({ k: 'done' });
  });
  it('STORY-087 AC11 not when the export failed', async () => {
    const p = page('family', { fails: true }); await p.run();
    expect(events).toContain('started');
    expect(events).not.toContain('saved'); expect(events).not.toContain('told t');
    expect((await p.screen())['view']).toMatchObject({ k: 'failed' });
  });
  it('STORY-087 AC11 not when no report could be added: the file is saved, and it is not a copy', async () => {
    const p = page('family', { noLinks: true }); await p.run();
    expect(events).toEqual(['started', 'saved']);
    expect(await p.screen()).toMatchObject({ view: { k: 'done', files: 0, missing: 1 }, lastExport: null });
  });
  it('STORY-087 AC11 not when the person leaves before the file is made', async () => {
    let go!: () => void; const wait = new Promise<void>((r) => { go = r; });
    const p = page('family', { hold: wait }); await p.run();
    runner.current!.unmount(); go(); for (let i = 0; i < 30; i++) await tick();
    expect(events).toContain('started'); expect(events).not.toContain('saved'); expect(events).not.toContain('told t');
  });
  it.each([['mine', 'fhr-my-data-2027-01-01.zip'], ['family', 'fhr-family-2027-01-01.zip']] as const)('STORY-087 early in the morning in India the name (%s) holds the new day, as the README in the file does', async (scope, name) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T19:00:00Z') }); // 00:30 on 1 January in India
    try { names.length = 0; await page(scope).run(); expect(names).toEqual([name]); } finally { vi.useRealTimers(); }
  });
  it('STORY-087 AC11 not for "Download my data"', async () => {
    const p = page('mine'); await p.run();
    expect(events).toEqual(['saved']);
  });
  it.each([['says no', async () => false], ['fails', async () => { throw new Error('x'); }], ['never answers', () => new Promise<boolean>(() => {})]])('STORY-087 AC11 a server that %s takes nothing back: "Saved"', async (_n, answer) => {
    const p = page('family', { answer }); await p.run();
    expect((await p.screen())['view']).toMatchObject({ k: 'done' });
  });
  it('STORY-087 AC11 leaving while the server is told does not throw the saved file away', async () => {
    const p = page('family', { answer: () => new Promise(() => {}) }); await p.run();
    runner.current!.unmount(); for (let i = 0; i < 5; i++) await tick();
    expect(events).toEqual(['started', 'saved', 'told t']);
  });
});
