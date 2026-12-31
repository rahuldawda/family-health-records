// STORY-087: after Stop, "Try again" works at once although the stopped export is still ending; the two do not touch each other's file, screen or note; and the note keeps the name of every file
// that may be half written until somebody has been told.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string, o?: { file?: string; count?: number }) => [k, o?.file ?? o?.count].filter((v) => v !== undefined).join(' ') }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportFlow, exportName } = await import('../src/ExportFlow.tsx');
const { ExportLeftoverNotice } = await import('../src/ExportLeftoverNotice.tsx');
const { noteLeftover, removeLeftovers, NO_NAME, NOTE_TIMEOUT_MS } = await import('../src/export-leftover.ts');

const ticks = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const PROFILE = '00000000-0000-4000-8000-000000000002';
const DOC = { id: '00000000-0000-4000-8000-000000000003', profile_id: PROFILE, uploaded_by: 'a', doc_type: 'lab_report', doc_date: null, mime_type: 'application/pdf', deleted_at: null };
const store = (first: string | null = null) => { const s = { kept: first }; return { s, note: { read: async () => s.kept, write: async (v: string) => { s.kept = v; }, clear: async () => { s.kept = null; } } }; };

/** The first download hangs until `release`, and does not listen to the signal; later ones finish. Every file has a number: `deletes` holds the numbers. A file cannot be removed while `stuck`. */
function world(o: { stuck?: boolean; kept?: string } = {}) {
  let release!: () => void; const held = new Promise<void>((r) => { release = r; });
  const w = { stuck: o.stuck ?? false, failWrites: false, files: 0, downloads: 0, deletes: [] as number[], signals: [] as (AbortSignal | undefined)[] };
  const { s, note } = store(o.kept ?? null);
  const saf = { pickDirectory: async () => ({ createFile: (name: string) => {
    const n = ++w.files;
    return { uri: `content://picked/document/primary%3ADownload%2F${n === 1 ? name : name.replace('.zip', ` (${n - 1}).zip`)}`, open: () => ({ writeBytes: async () => { if (w.failWrites) throw new Error('ENOSPC'); }, close: () => {} }),
      delete: () => { if (w.stuck) throw new Error('UnableToDelete'); w.deletes.push(n); } };
  } }) };
  const source = (_scope: string, signal?: AbortSignal) => ({
    source: {
      me: async () => { w.signals.push(signal); return { accountId: 'a', role: 'member', groupId: 'g', ownProfileId: PROFILE, displayName: '', email: '' }; },
      profiles: async () => [{ id: PROFILE, group_id: 'g', full_name: 'Asha' }], documents: async () => [DOC], labValues: async () => [], activity: async () => [], fileLink: async () => 'u',
    },
    openFile: async () => { const first = ++w.downloads === 1; return (async function* () { if (first) await held; yield new Uint8Array([1]); })(); },
    lastFamilyExport: async () => null,
  });
  const backRef = { current: null as null | (() => boolean) };
  const props = { scope: 'mine' as const, source: source as never, family: {} as never, token: async () => 't', saf: saf as never, note, backRef, onBack: vi.fn() };
  const draw = () => runner.current!.settle(ExportFlow, props);
  const screen = async () => all(await draw(), 'ExportScreen')[0]!.props;
  const press = async () => { (await screen())['onStart'](); await ticks(); };
  const stop = async () => {
    expect(backRef.current!()).toBe(true);
    all(await draw(), 'Button').find((b) => b.props['testID'] === 'export-stop-yes')!.props['onPress'](); await ticks(5);
  };
  return { w, s, note, props, backRef, screen, press, stop, release, view: async () => (await screen())['view'] };
}
beforeEach(() => { runner.current!.reset(); vi.spyOn(console, 'info').mockImplementation(() => undefined); });

describe('STORY-087 "Try again" after Stop left a file', () => {
  it('STORY-087 it makes a new file at once, although the stopped export has not ended', async () => {
    const x = world({ stuck: true });
    await x.press(); await x.stop();
    expect(await x.view()).toMatchObject({ k: 'failed', leftover: { stopped: true } });
    x.w.stuck = false;
    await x.press();
    expect(await x.view()).toMatchObject({ k: 'done', files: 1 });
    expect(x.w.files).toBe(2);
  });
  it('STORY-087 the stopped export ends later: the finished file and its screen stay as they are', async () => {
    const x = world({ stuck: true });
    await x.press(); await x.stop(); x.w.stuck = false; await x.press();
    x.release(); await ticks();
    expect(await x.view()).toMatchObject({ k: 'done', files: 1 });
    expect(x.w.deletes).not.toContain(2);
  });
  it('STORY-087 Stop ends the requests of its own export only', async () => {
    const x = world({ stuck: true });
    await x.press(); const first = x.w.signals[0]; expect(first?.aborted).toBe(false);
    await x.stop(); expect(first?.aborted).toBe(true);
    x.w.stuck = false; await x.press(); expect(x.w.signals.at(-1)).not.toBe(first); expect(await x.view()).toMatchObject({ k: 'done', files: 1 });
  });
  it('STORY-087 leaving the screen (app lock, sign-out) ends the requests too', async () => {
    const x = world();
    await x.press(); runner.current!.unmount(); await ticks(5);
    expect(x.w.signals[0]?.aborted).toBe(true);
  });
});

describe('STORY-087 the moment the file is complete', () => {
  it('STORY-087 "Saved" shows at once, and Back asks nothing, although the note is still being cleared', async () => {
    const x = world(); x.release(); x.note.clear = () => new Promise(() => {});
    await x.press();
    expect(await x.view()).toMatchObject({ k: 'done' });
    expect(x.backRef.current!()).toBe(false);
    runner.current!.unmount(); await ticks(5);
    expect(x.w.deletes).toEqual([]);
  });
});

describe('STORY-087 the note of files that may be half written', () => {
  it('STORY-087 a new export keeps the name of an older file, while it runs and after it', async () => {
    const x = world({ kept: 'older.zip' });
    await x.press();
    expect(x.s.kept).toMatch(/^older\.zip\nfamily-health-records-mine-.*\.zip$/);
    x.release(); await ticks();
    expect(await x.view()).toMatchObject({ k: 'done' });
    expect(x.s.kept).toBe('older.zip');
  });
  it('STORY-087 the same name in two folders is two files', async () => {
    const { s, note } = store();
    await Promise.all([noteLeftover(note, 'a.zip').added, noteLeftover(note, 'a.zip').added, removeLeftovers(note, ['a.zip'])]);
    expect(s.kept).toBe('a.zip');
  });
  it('STORY-087 a list that cannot be read: a new name is kept, and nothing is taken out', async () => {
    const { s, note } = store('a.zip'); const broken = { ...note, read: async () => { throw new Error('x'); } };
    await removeLeftovers(broken, ['a.zip']); expect(s.kept).toBe('a.zip');
    await noteLeftover(broken, 'b.zip').added; expect(s.kept).toBe('b.zip');
  });
  it('STORY-087 a store that never answers does not hold up the exports after it', async () => {
    vi.useFakeTimers();
    try {
      const { s, note } = store(); let hangs = true;
      const slow = { ...note, read: () => (hangs ? new Promise<null>(() => {}) : note.read()) };
      const first = noteLeftover(slow, 'a.zip').added;
      await vi.advanceTimersByTimeAsync(NOTE_TIMEOUT_MS); await first;
      hangs = false; await noteLeftover(slow, 'b.zip').added;
      expect(s.kept).toBe('b.zip');
    } finally { vi.useRealTimers(); }
  });
  it.each([
    ['add', (n: Parameters<typeof noteLeftover>[0]) => noteLeftover(n, 'first.zip').added, 'old.zip\nnew.zip\nfirst.zip'],
    ['remove', (n: Parameters<typeof noteLeftover>[0]) => removeLeftovers(n, ['old.zip']), 'new.zip'],
  ])('STORY-087 a list that is read too late (%s) does not write over a newer one: the change is made again on the new list', async (_n, change, kept) => {
    vi.useFakeTimers();
    try {
      const { s, note } = store('old.zip'); let answer!: () => void; let reads = 0;
      const slow = { ...note, read: () => { const was = s.kept; return ++reads === 1 ? new Promise<string | null>((r) => { answer = () => { r(was); }; }) : note.read(); } };
      const late = change(slow);
      await vi.advanceTimersByTimeAsync(NOTE_TIMEOUT_MS); await late;
      await noteLeftover(slow, 'new.zip').added;
      answer(); await vi.advanceTimersByTimeAsync(1);
      expect(s.kept).toBe(kept);
    } finally { vi.useRealTimers(); }
  });
  it('STORY-087 a list that is read only after the export is over does not name the file that was saved', async () => {
    const x = world(); x.release(); const read = x.note.read; let answer!: () => void; let reads = 0;
    x.note.read = () => (++reads === 1 ? new Promise<string | null>((r) => { answer = () => { r(null); }; }) : read());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const drawn = runner.current!.settle(ExportFlow, x.props); await vi.advanceTimersByTimeAsync(10);
      all(await drawn, 'ExportScreen')[0]!.props['onStart']();
      await vi.advanceTimersByTimeAsync(NOTE_TIMEOUT_MS + 10);
      answer(); await vi.advanceTimersByTimeAsync(10);
    } finally { vi.useRealTimers(); }
    expect(await x.view()).toMatchObject({ k: 'done' });
    expect(reads).toBeGreaterThan(2); expect(x.s.kept).toBeNull();
  });
  it('STORY-087 an export that ends before its name is in the note takes out no older file, also when both have no name', async () => {
    const { s, note } = store(NO_NAME);
    const mine = noteLeftover(note, NO_NAME); await Promise.all([mine.gone(), mine.gone(), mine.added]);
    expect(s.kept).toBe(NO_NAME);
    const next = noteLeftover(note, NO_NAME); await next.added; expect(s.kept).toBe(`${NO_NAME}\n${NO_NAME}`);
    await next.gone(); await next.gone(); expect(s.kept).toBe(NO_NAME);
  });
  it('STORY-087 when the store refuses to add a name, the export that ends takes out no older file, also when both have no name', async () => {
    const { s, note } = store(NO_NAME); const write = note.write;
    note.write = async () => { throw new Error('refused'); };
    const mine = noteLeftover(note, NO_NAME); await mine.added;
    note.write = write;
    await mine.gone();
    expect(s.kept).toBe(NO_NAME);
  });
  it('STORY-087 the same when the store refuses only after the export went on without it', async () => {
    vi.useFakeTimers();
    try {
      const { s, note } = store(NO_NAME); const write = note.write; let refuse!: () => void;
      note.write = () => new Promise<void>((_, no) => { refuse = () => { no(new Error('refused')); }; });
      const mine = noteLeftover(note, NO_NAME); await vi.advanceTimersByTimeAsync(NOTE_TIMEOUT_MS); await mine.added;
      note.write = write;
      const gone = mine.gone(); await vi.advanceTimersByTimeAsync(1); await gone;
      refuse(); await vi.advanceTimersByTimeAsync(1);
      expect(s.kept).toBe(NO_NAME);
    } finally { vi.useRealTimers(); }
  });
  it('STORY-087 at the next start every name is shown once, the count holds the files without a name too, and OK clears them', async () => {
    const { s, note } = store(`a.zip\n${NO_NAME}\nb.zip\na.zip`);
    const draw = () => runner.current!.settle(ExportLeftoverNotice, { note, show: true });
    const tree = await draw();
    expect(all(tree, 'Body').filter((b) => b.props['testID'] === 'export-leftover-notice-name').map((b) => b.props['children'])).toEqual(['export.leftoverName a.zip', 'export.leftoverName b.zip']);
    expect(all(tree, 'Body')[0]!.props['children']).toBe('export.leftover 4');
    expect(all(tree, 'Heading')[0]!.props['children']).toBe('export.leftoverTitle 4');
    all(tree, 'Button')[0]!.props['onPress'](); await ticks(5);
    expect(await draw()).toBeNull(); expect(s.kept).toBeNull();
  });
});

describe('STORY-087 names and words', () => {
  it('STORY-087 the name holds the day and the time on this phone, so two exports of one day differ', () => {
    expect(exportName('mine', new Date(2026, 11, 31, 9, 5, 7))).toBe('family-health-records-mine-2026-12-31-090507.zip');
    expect(exportName('family', new Date(2026, 0, 1, 23, 59, 59))).toBe('family-health-records-family-2026-01-01-235959.zip');
  });
  it('STORY-087 a failed export ends its requests', async () => {
    const x = world(); x.release(); x.w.failWrites = true;
    await x.press();
    expect(await x.view()).toMatchObject({ k: 'failed' });
    expect(x.w.signals[0]?.aborted).toBe(true);
  });
  it('STORY-087 the words for one file and for more', () => {
    const { t } = createI18n({ locale: 'en-IN' }).instance;
    expect(t('export.leftoverTitle', { count: 1 })).toBe('Your download did not finish');
    expect(t('export.leftover', { count: 1 })).toBe('Part of your file may still be in the folder you chose. It can hold health records, so please delete it.');
    expect(t('export.leftoverTitle', { count: 2 })).toBe('Some of your downloads did not finish');
    expect(t('export.leftover', { count: 2 })).toBe('Parts of 2 files may still be in the folders you chose. They can hold health records, so please delete them all.');
  });
});
