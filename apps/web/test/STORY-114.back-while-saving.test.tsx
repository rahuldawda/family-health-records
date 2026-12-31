// STORY-114, web: the browser's Back while a correction is saving. The sheet stays, so the answer still reaches the screen behind it. Made-up ids only.
import { beforeEach, expect, it, vi } from 'vitest';

const m = await vi.hoisted(async () => (await import('./helpers/mount.ts')).mounter());
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...m.hooks }));

// a browser's history: `at` is the entry the page stands on, and both ways of moving tell the page
let entries: { path: string; state: unknown }[] = [];
let at = 0;
const pops = new Set<() => void>();
const move = (by: number) => { at += by; for (const f of [...pops]) f(); };
vi.stubGlobal('location', { get pathname() { return entries[at]!.path; }, search: '' });
vi.stubGlobal('history', { get state() { return entries[at]!.state; }, pushState: (state: unknown) => { entries = [...entries.slice(0, at + 1), { path: entries[at]!.path, state }]; at++; }, back: () => move(-1), forward: () => move(1) });
vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => pops.add(f), removeEventListener: (_: string, f: () => void) => pops.delete(f) });
vi.stubGlobal('document', { activeElement: null, querySelector: () => null });

const { useValueSheet } = await import('../src/corrections/useValueSheet.ts');
type Host = ReturnType<typeof useValueSheet>;
const Page = () => useValueSheet('h1'); // eslint-disable-line react-hooks/rules-of-hooks
const draw = async () => (await m.settle(Page, {})) as Host;

beforeEach(() => { m.unmount(); pops.clear(); entries = [{ path: '/reports', state: null }, { path: '/reports/d-1', state: null }]; at = 1; });

it('STORY-114 Back while "Saving...": the sheet stays, on its own history entry; once the answer is there, Back closes it', async () => {
  (await draw()).open('v-1', '#row');
  (await draw()).onSaving(true);
  move(-1);
  expect((await draw()).sheet).toEqual({ valueId: 'v-1', from: '#row' });
  expect(at, 'the next Back is again the sheet\'s').toBe(2);
  move(-1);
  expect((await draw()).sheet, 'pressed again').not.toBeNull();
  (await draw()).onSaving(false);
  move(-1);
  expect((await draw()).sheet).toBeNull();
  expect(at).toBe(1);
});
it('STORY-114 someone who goes further back than the sheet while it saves is not brought back', async () => {
  (await draw()).open('v-1', '#row');
  (await draw()).onSaving(true);
  move(-2);
  expect((await draw()).sheet).toBeNull();
  expect(at).toBe(0);
});
it('STORY-114 with nothing saving, Back closes the sheet at once', async () => {
  (await draw()).open('v-1', '#row');
  await draw();
  move(-1);
  expect((await draw()).sheet).toBeNull();
});
