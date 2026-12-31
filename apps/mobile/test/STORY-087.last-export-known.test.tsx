// STORY-087 AC11, AC12 (mobile): the export screen says that there is no saved export only when the server said so. While the date is read, and when it cannot be read, it says that instead.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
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
const online = { is: true };
const { ExportFlow } = await import('../src/ExportFlow.tsx');

type Answer = string | null | undefined;
const LAST = '2026-09-12T10:00:00Z';
function open(...answers: (Answer | Promise<Answer>)[]) {
  let reads = 0;
  const source = () => ({ lastFamilyExport: async () => answers[reads++] });
  const fixed = { scope: 'family' as const, source: source as never, family: {} as never, token: async () => 't', saf: {} as never, note: {} as never, onBack: () => {} };
  const screen = async () => all(await runner.current!.settle(ExportFlow, { ...fixed, online: online.is }), 'ExportScreen')[0]!.props;
  return { reads: () => reads, state: async () => { await screen(); const p = await screen(); return [p['lastExport'], p['lastFailed']]; } };
}
beforeEach(() => { runner.current!.reset(); online.is = true; });

describe('STORY-087 AC12 what the screen knows of the last export', () => {
  it('STORY-087 AC12 not known while it is read, then the answer', async () => {
    let answer!: (a: Answer) => void; const x = open(new Promise<Answer>((r) => { answer = r; }));
    expect(await x.state()).toEqual([undefined, false]);
    answer(LAST);
    expect(await x.state()).toEqual([LAST, false]);
  });
  it('STORY-087 AC12 none, when the server has none', async () => { expect(await open(null).state()).toEqual([null, false]); });
  it('STORY-087 AC12 a read that failed is not "none"', async () => { const x = open(undefined); expect(await x.state()).toEqual([undefined, true]); expect(x.reads()).toBe(1); });
  it('STORY-087 AC12 offline nothing is read; back online it is, and once it is known it is not read again', async () => {
    online.is = false; const x = open(LAST);
    expect(await x.state()).toEqual([undefined, true]); expect(x.reads()).toBe(0);
    online.is = true; expect((await x.state())[0]).toBe(LAST);
    online.is = false; await x.state(); online.is = true; expect((await x.state())[0]).toBe(LAST);
    expect(x.reads()).toBe(1);
  });
  it('STORY-087 AC12 after a failed read it is read again when the connection comes back, and "could not check" stays until the answer', async () => {
    let answer!: (a: Answer) => void; const x = open(undefined, new Promise<Answer>((r) => { answer = r; }));
    await x.state(); online.is = false; await x.state(); online.is = true;
    expect(await x.state()).toEqual([undefined, true]); expect(x.reads()).toBe(2);
    answer(null); expect((await x.state())[0]).toBeNull();
  });
});

describe('STORY-087 AC12 the words', () => {
  const i18n = createI18n({ locale: 'en-IN' }).instance;
  it.each<[string, { lastExport?: string | null; lastFailed?: boolean }, string[]]>([
    ['while it is read', {}, ['export.lastChecking']],
    ['when it could not be read', { lastFailed: true }, ['export.lastUnknown']],
    ['with none in the 12 months the server keeps', { lastExport: null }, ['export.lastNever', 'export.habit']],
    ['with a date', { lastExport: new Date().toISOString() }, ['export.last']],
  ])('STORY-087 AC12 %s', async (_when, known, keys) => {
    const { ExportScreen } = await import('../src/ExportScreen.tsx');
    const lines = ['export.last', 'export.lastNever', 'export.lastChecking', 'export.lastUnknown', 'export.habit', 'export.due'];
    runner.current!.reset();
    const tree = await runner.current!.settle(ExportScreen, { scope: 'family', view: { k: 'idle' }, online: true, onStart: () => {}, onBack: () => {}, ...known });
    const shown = all(tree, 'Body').map((b) => String(b.props['children']));
    expect(shown.filter((w) => lines.includes(w))).toEqual(keys);
  });
  it('STORY-087 AC12 the sentences', () => {
    expect(['lastNever', 'habit', 'lastChecking', 'lastUnknown'].map((k) => i18n.t(`export.${k}` as never))).toEqual([
      'No saved export in the last 12 months.', 'Make an export every 3 months, so your family always has a copy.', 'Checking your last export...', 'We could not check when you last exported.',
    ]);
  });
});
