// STORY-067 (developer tests, web): a whole invite message pasted into the field keeps the link apart from the words. A text input removes line breaks from what it is given, which in some
// browsers joins the next line to the token; the field therefore turns them into spaces itself. The web app's own share is "Copy link" (the bare link); the two-line text comes from Android.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parsePastedInvite } from '@fhr/core';

const state = vi.hoisted(() => ({ cells: [] as { v: unknown }[], at: 0 }));
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useId: () => 'id',
  useState: (init: unknown) => { const i = state.at++; state.cells[i] ??= { v: init }; const c = state.cells[i]!; return [c.v, (n: unknown) => { c.v = n; }]; },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { InviteLinkField } = await import('../src/InviteLinkField.tsx');
const { InviteProblemScreen } = await import('../src/InviteScreens.tsx');

type El = { props: Record<string, unknown> & { children?: unknown } };
const find = (n: unknown, id: string): El | null => {
  if (!n || typeof n !== 'object') return null;
  if (Array.isArray(n)) return n.reduce<El | null>((f, x) => f ?? find(x, id), null);
  const el = n as El;
  return el.props?.['data-testid'] === id ? el : find(el.props?.children, id);
};
const token = 'A'.repeat(43);
const link = `https://fhr.example.test/join#t=${token}`;
const message = `${link}\nThis invite is for someone 18 or older.`;

describe('STORY-067 pasting a shared invite message (web)', () => {
  it('STORY-067 the pasted lines stay apart, and Use this link is given text with exactly that invite', () => {
    state.cells = [];
    const use = vi.fn(() => true);
    const draw = () => { state.at = 0; return InviteLinkField({ onUseInviteLink: use }) as unknown as El; };
    const preventDefault = vi.fn();
    (find(draw(), 'invite-link-input')!.props.onPaste as (e: unknown) => void)({ clipboardData: { getData: () => message }, currentTarget: { selectionStart: 0, selectionEnd: 0 }, preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    (find(draw(), 'invite-link-use')!.props.onClick as () => void)();
    const [given] = use.mock.calls[0] as unknown as [string];
    expect(given).not.toContain('\n');
    expect(parsePastedInvite(given, { allowedOrigins: ['https://fhr.example.test'] })).toEqual({ token });
  });
  it('STORY-067 a paste of one line is left to the browser', () => {
    state.cells = []; state.at = 0;
    const preventDefault = vi.fn();
    const el = InviteLinkField({ onUseInviteLink: () => true }) as unknown as El;
    (find(el, 'invite-link-input')!.props.onPaste as (e: unknown) => void)({ clipboardData: { getData: () => link }, currentTarget: {}, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
  });
  it('STORY-067 the app reads the field with the message reader, and links from the address with the strict one', () => {
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/const useInviteLink = [^\n]*\n\s*const p = parsePastedInvite\(value, \{ allowedOrigins: \[s\.origin\] \}\);/);
  });
});

describe('STORY-067 the "already used" screen (web)', () => {
  const texts = (n: unknown): unknown[] => (Array.isArray(n) ? n.flatMap(texts) : n && typeof n === 'object' ? texts((n as El).props?.children) : [n]);
  const said = (kind: 'used' | 'unknown' | 'expired' | 'member') => texts(InviteProblemScreen({ kind, onBack: () => {} }));
  it('STORY-067 says what a person who has joined does next', () => {
    expect(said('used')).toContain('signin.problem.usedJoined');
  });
  it.each(['unknown', 'expired', 'member'] as const)('STORY-067 "%s" does not say it', (kind) => {
    expect(said(kind)).not.toContain('signin.problem.usedJoined');
  });
});
