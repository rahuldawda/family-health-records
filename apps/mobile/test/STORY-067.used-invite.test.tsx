// STORY-067 (developer tests): the "already used" screen also tells a person who has joined how to get in. The other invite problem screens do not say it.
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), useContext: (c: { _currentValue: unknown }) => c._currentValue }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { InviteProblemScreen } = await import('../src/InviteScreens.tsx');

type El = { props: Record<string, unknown> };
const texts = (n: unknown): unknown[] => (Array.isArray(n) ? n.flatMap(texts) : n && typeof n === 'object' ? texts((n as El).props['children']) : [n]);
const said = (kind: 'used' | 'unknown' | 'expired' | 'member') => texts(InviteProblemScreen({ kind, onBack: () => {} }));

describe('STORY-067 the invite problem screens', () => {
  it('STORY-067 "already used" says what a person who has joined does next', () => {
    expect(said('used')).toContain('signin.problem.usedJoined');
  });
  it.each(['unknown', 'expired', 'member'] as const)('STORY-067 "%s" does not say it', (kind) => {
    expect(said(kind)).not.toContain('signin.problem.usedJoined');
  });
});
