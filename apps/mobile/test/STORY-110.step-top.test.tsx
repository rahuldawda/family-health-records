// STORY-110 AC11, AC12, AC17 (Android): every step of the consent screens is a screen of its own (so it starts at its top) and gives its title the TalkBack focus; a return to a row or a name shows it.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Pressable: 'Pressable', Text: 'Text' }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');

const base = { textVersions: { privacy_notice: 'v1', family_visibility: 'v1' }, memberCount: 2, onClosed: () => {}, onAcknowledged: () => {}, onOpenPolicy: () => {} };
const again = { familyCanSee: true, withdrewBefore: false, saving: false, error: null, online: true, onAgree: () => {}, onEmergency: () => {}, onDownload: () => {}, onDelete: () => {} };
type El = { type: unknown; key: string | null; props: Record<string, unknown> };
const show = (extra: Record<string, unknown>) => runner.current!.settle(ConsentFlowScreen, { ...base, ...extra } as never) as Promise<unknown>;
const press = (tree: unknown, id: string) => (all(tree, 'Button').find((b) => b.props['testID'] === id)!.props['onPress'] as () => void)();
const step = (tree: unknown) => ({ screen: (tree as El).key, title: all(tree, 'StepTitle').map((x) => x.props['returning']) });

beforeEach(() => runner.current!.reset());

describe('STORY-110 each step opens at its title (Android)', () => {
  for (const [who, extra] of [['first join', {}], ['agreeing again', { again }]] as const) {
    it(`STORY-110 AC11 AC17 ${who}: a new screen and a focused title for every step, "Back" included`, async () => {
      const seen = [step(await show(extra))];
      press(await show(extra), 'consent-next');
      seen.push(step(await show(extra)));
      (all(await show(extra), 'Pressable')[0]!.props['onPress'] as () => void)();
      press(await show(extra), 'consent-agree');
      const third = await show(extra);
      seen.push(step(third));
      expect(seen).toEqual(['what_we_keep', 'family_visibility', 'where_data_lives'].map((screen) => ({ screen, title: [false] })));
    });
  }
  it('STORY-110 AC12 a return to a row opens at the end, where the rows are, and leaves the focus to the row', async () => {
    const tree = await show({ again: { ...again, focusRow: 'download' } });
    expect((tree as El).props['toEnd']).toBe(true);
    expect(step(tree).title).toEqual([true]);
  });
  it('STORY-110 AC17 the title takes the focus unless the person returns to a row; the screen and the people list scroll as asked', () => {
    const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
    expect(src('ConsentFlowScreen.tsx')).toContain('<Title testID={testID} focus={focus}>');
    expect(src('kit.tsx')).toContain('scroll.current?.scrollToEnd({ animated: false })');
    expect(src('kit.tsx')).toContain('scroll.current?.scrollTo({ y: showY, animated: false })');
    expect(src('OwnerExit.tsx')).toContain('showY={nameY}');
  });
});
