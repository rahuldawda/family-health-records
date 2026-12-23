// STORY-087 (security review E2 and E3, web): leaving before the file is made makes no file, and the export does not outlive its screen (sign-out).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const nav = vi.hoisted(() => vi.fn());
vi.mock('../src/router.ts', async (original) => ({ ...(await original<typeof import('../src/router.ts')>()), navigate: nav }));
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => true }));
const sink = vi.hoisted(() => ({ made: 0, aborted: 0, saved: 0, bytes: 0 }));
vi.mock('../src/export-sink.ts', async (original) => {
  const { createZipArchive } = await import('@fhr/core');
  return {
    ...(await original<typeof import('../src/export-sink.ts')>()),
    createBrowserSink: async () => {
      sink.made += 1;
      const zip = createZipArchive((c) => { sink.bytes += c.length; });
      return { k: 'ready', save: () => { sink.saved += 1; }, writer: { add: zip.add, close: zip.close, abort: async () => { sink.aborted += 1; await zip.abort(); } } };
    },
  };
});
const { ExportPage } = await import('../src/ExportPage.tsx');

const tick = () => new Promise((r) => setTimeout(r, 0));
const gate = () => { let open!: () => void; const wait = new Promise<void>((r) => { open = r; }); return { wait, open }; };
const PROFILE = '00000000-0000-4000-8000-000000000002';
const DOC = { id: '00000000-0000-4000-8000-000000000003', profile_id: PROFILE, uploaded_by: 'a', doc_type: 'lab_report', doc_date: null, mime_type: 'application/pdf', deleted_at: null };

function page(hold: { me?: ReturnType<typeof gate>; file?: ReturnType<typeof gate>; rows?: ReturnType<typeof gate> }) {
  const reads = { me: hold.me?.wait ?? Promise.resolve(), file: hold.file?.wait ?? Promise.resolve() };
  const source = () => ({
    source: {
      me: async () => { await reads.me; return { accountId: 'a', role: 'member', groupId: 'g', ownProfileId: PROFILE, displayName: '', email: '' }; },
      profiles: async () => [{ id: PROFILE, group_id: 'g', full_name: 'Asha' }],
      documents: async () => [DOC], labValues: async () => [], activity: async () => [], fileLink: async () => 'u',
    },
    openFile: async () => (async function* () { await reads.file; yield new Uint8Array([1]); })(),
    lastFamilyExport: async () => null,
  });
  const first = () => { const s = source(); const documents = s.source.documents; return { ...s, source: { ...s.source, documents: async () => { await hold.rows?.wait; return documents(); } } }; };
  const props = { s: { exportSource: first } as never, scope: 'mine' as const };
  return async () => { all(await runner.current!.settle(ExportPage, props), 'ExportScreen')[0]!.props['onStart'](); for (let i = 0; i < 5; i++) await tick(); };
}

beforeEach(() => { runner.current!.reset(); nav.mockClear(); Object.assign(sink, { made: 0, aborted: 0, saved: 0, bytes: 0 }); vi.spyOn(console, 'info').mockImplementation(() => undefined); vi.stubGlobal('location', { pathname: '/elsewhere' }); vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} }); });

describe('STORY-087 E2 leaving before the file is made (web)', () => {
  it('STORY-087 no save dialog, no file, and the person is not pulled back', async () => {
    const rows = gate();
    const start = page({ rows });
    await start();
    runner.current!.unmount();
    rows.open(); for (let i = 0; i < 20; i++) await tick();
    expect(sink.made).toBe(0);
    expect(nav).not.toHaveBeenCalled();
  });
});

describe('STORY-087 E3 the screen goes away during the export (web)', () => {
  it('STORY-087 the export stops and nothing is saved', async () => {
    const file = gate();
    const start = page({ file });
    await start();
    runner.current!.unmount();
    const written = sink.bytes;
    file.open(); for (let i = 0; i < 20; i++) await tick();
    expect(sink.aborted).toBeGreaterThan(0);
    expect(sink.saved).toBe(0);
    expect(sink.bytes).toBe(written);
    expect(nav).not.toHaveBeenCalled();
  });
});
