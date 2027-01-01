// STORY-121 AC8 to AC10 (Android): the invite says each thing once, names the family as a family, and reads well when nobody is named as the inviter. Same words as the web.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { InviteScreen } = await import('../src/InviteScreens.tsx');

const noop = () => {};
const draw = (preview: { familyName: string; inviterFirstName: string; memberCount: number } | null, more: object = {}) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><InviteScreen preview={preview} onJoin={noop} onNotNow={noop} onRetry={noop} {...more} /></I18nextProvider>,
);
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').replaceAll('&quot;', '"');
const preview = (html: string) => /data-testid="invite-preview"[^>]*>([^<]*)</.exec(html)?.[1]?.replaceAll('&quot;', '"');

describe('STORY-121 the invite screen (Android)', () => {
  it('STORY-121 AC8 one title with the family, one line with who invited and how many have joined', () => {
    const html = draw({ familyName: 'Test', inviterFirstName: 'Olive', memberCount: 3 });
    expect(words(html)).toContain('|Invite to join family "Test"|');
    expect(preview(html)).toBe('Olive invited you. 3 people have joined.');
    expect(words(html).match(/Test/g)).toHaveLength(1);
  });
  it('STORY-121 AC9 no inviter, no count, or neither: that part is left out; the id stays, on the title', () => {
    expect(preview(draw({ familyName: 'Test', inviterFirstName: '', memberCount: 1 }))).toBe('1 person has joined.');
    expect(preview(draw({ familyName: 'Test', inviterFirstName: 'Olive', memberCount: 0 }))).toBe('Olive invited you.');
    const bare = draw({ familyName: 'Test', inviterFirstName: '', memberCount: 0 });
    expect(preview(bare)).toBe('Invite to join family "Test"'); expect(bare.match(/data-testid="invite-preview"/g)).toHaveLength(1);
  });
  it('STORY-121 AC10 while the invite is checked, and when that fails, the title is plain', () => {
    for (const more of [{ loading: true }, { failed: true }]) { const html = draw(null, more); expect(words(html)).toContain('|Join a family|'); expect(html).not.toContain('invite-join'); }
  });
});
