// STORY-110, STORY-091 (Android): the family consent screen leaves out "… people in your family can sign in to this app" when the number is not known (0), and shows it otherwise.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count === undefined ? k : `${k} ${o.count}`) }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Pressable: 'Pressable', Text: 'Text' }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');

const base = { textVersions: { privacy_notice: 'v1', family_visibility: 'v1' }, onClosed: () => {}, onAcknowledged: () => {}, onOpenPolicy: () => {} };
async function familyStep(memberCount: number) {
  const show = () => runner.current!.settle(ConsentFlowScreen, { ...base, memberCount } as never);
  const press = (tree: unknown, id: string) => (all(tree, 'Button').find((b) => b.props['testID'] === id)!.props['onPress'] as () => void)();
  press(await show(), 'consent-next');
  return all(await show(), 'Body').map((p) => p.props['children']);
}
beforeEach(() => runner.current!.reset());

describe('STORY-110 the number of people on the family consent screen (Android)', () => {
  it('STORY-110 a known number is shown', async () => {
    expect(await familyStep(3)).toContain('consent.family.count 3');
  });
  it('STORY-110 a number that is not known is left out, and the rest of the page stays', async () => {
    const words = await familyStep(0);
    expect(words.filter((w) => String(w).startsWith('consent.family.count'))).toEqual([]);
    expect(words).toEqual(expect.arrayContaining(['consent.family.body', 'consent.family.leave', 'consent.family.withdraw']));
  });
  it('STORY-110 a person who agrees again is told no number: the rows they may read leave out members whose agreement does not stand right now', () => {
    const src = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    const counts = [...src.matchAll(/<ConsentFlowScreen\b[^\n]*(?:\n[^\n]*){0,2}?memberCount=\{([^}]*)\}/g)].map((m) => m[1]!.replace(/\/\*.*?\*\//g, '').trim());
    expect(counts).toEqual(["preview?.kind === 'ok' ? preview.preview.memberCount : 0", '0']); // the join path (counted by the server), then "agree again"
    expect(src).not.toMatch(/memberCount: (?!r\.memberCount|x\.memberCount)/); // only the answer of the invite is ever passed on
  });
});
