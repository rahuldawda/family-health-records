// STORY-122 AC3: the emergency card opened offline before any card was saved on this phone. The name is not known then; the title says what the page is.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Text: 'Text', ScrollView: 'ScrollView', BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');

const title = (props: Record<string, unknown>): unknown => {
  const tree = EmergencyCardView(props as never);
  const found: unknown[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const el = n as { props?: { testID?: string; children?: unknown } } | null;
    if (!el?.props) return;
    if (el.props.testID === 'ec-title') found.push(el.props.children);
    walk(el.props.children);
  };
  walk(tree);
  return found[0];
};

describe('STORY-122 AC3 the emergency card with no name', () => {
  beforeEach(() => { runner.current!.reset(); });
  it('STORY-122 AC3 offline, nothing saved on this phone: the title is "Emergency card", never empty', async () => {
    const store = { ids: async () => [], read: async () => ({ state: 'none' as const }) };
    const props = { api: {}, store, token: async () => null, online: false, look: 'standard', offlineOwn: 'p-me', canOpen: async () => false, onCall: () => {}, onExit: () => {} } as never;
    const view = all(await runner.current!.settle(EmergencyFlow, props), 'EmergencyCardView')[0]!;
    expect(view.props['status']).toBe('not_saved');
    expect(title(view.props)).toBe('emergency.whoseTitle');
  });
  it('STORY-122 AC3 a known name stays the title', () => {
    expect(title({ name: 'Asha', age: null, look: 'standard', entry: 'direct', card: null, updatedAt: null, status: 'not_saved', canEdit: false, canDial: false })).toBe('Asha');
  });
});
