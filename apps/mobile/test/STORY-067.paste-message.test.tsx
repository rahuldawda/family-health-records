// STORY-067 (developer tests, Android): the whole text the app's own Share sends, pasted into "Use an invite", is accepted.
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const state = vi.hoisted(() => ({ cells: [] as { v: unknown }[], at: 0 }));
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useState: (init: unknown) => { const i = state.at++; state.cells[i] ??= { v: init }; const c = state.cells[i]!; return [c.v, (n: unknown) => { c.v = n; }]; },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/kit.tsx', () => ({ Screen: 'Screen', BackButton: 'BackButton', Button: 'Button', Title: 'Title', Body: 'Body', useColors: () => ({}), useScale: () => ({}) }));
const { UseInviteScreen } = await import('../src/InviteScreens.tsx');
const { inviteShareText } = await import('../src/invite-share.ts');

type El = { props: Record<string, unknown> & { children?: unknown } };
const find = (n: unknown, id: string): El | null => {
  if (!n || typeof n !== 'object') return null;
  if (Array.isArray(n)) return n.reduce<El | null>((f, x) => f ?? find(x, id), null);
  const el = n as El;
  if (el.props?.testID === id) return el;
  return find(el.props?.children, id) ?? find(el.props?.footer, id) ?? find(el.props?.header, id);
};

describe('STORY-067 pasting the shared invite message (Android)', () => {
  const token = 'A'.repeat(43);
  const message = inviteShareText(`https://fhr.example.test/join#t=${token}`, createI18n({ locale: 'en-IN' }).instance.t);
  it('STORY-067 the shared text is the link and a second line', () => { expect(message.split('\n')).toHaveLength(2); });
  it.each([['with its line break', message], ['with the line break shown as a space', message.replace('\n', ' ')]])('STORY-067 is accepted %s', (_n, pasted) => {
    state.cells = [];
    const onToken = vi.fn();
    const draw = () => { state.at = 0; return UseInviteScreen({ allowedOrigins: ['https://fhr.example.test'], onToken, onBack: () => {} }) as unknown as El; };
    (find(draw(), 'invite-link-input')!.props.onChangeText as (v: string) => void)(pasted);
    (find(draw(), 'invite-link-use')!.props.onPress as () => void)();
    expect(onToken).toHaveBeenCalledWith(token);
  });
});
