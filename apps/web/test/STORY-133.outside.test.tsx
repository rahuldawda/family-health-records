// STORY-133 (web): the pages before signing in, in the new look. Drawn to text. Made-up names.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { InviteProblemScreen, InviteScreen } from '../src/InviteScreens.tsx';
import { SignInScreen } from '../src/SignInScreen.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replaceAll('&#x27;', "'").replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};

describe('STORY-133 before signing in (web)', () => {
  it('STORY-133 AC13 sign-in: one large line, one main button, what is asked of Google beside it, and nothing loaded from elsewhere', () => {
    const html = draw(<SignInScreen onContinueWithGoogle={noop} onUseInviteLink={noop} />);
    expect(text(html)).toBe("Family Health Records Privacy Delete account Your family's medical reports in one place. Continue with Google I have an invite link We ask only for your name, email and profile picture link. To use it you need an invitation from someone in your family. Have an invite? Open the link your family sent you. If you only have the link as text, paste it here. Invite link Use this link Ask the person in your family who runs this app to send you one.");
    expect(html).not.toMatch(/https?:/);
    expect(html).toMatch(/aria-expanded="false"[^>]*aria-controls="([^"]+)"/);
    expect(html).toMatch(/class="look-outside__form" hidden=""/);
  });
  it('STORY-133 AC13 a failure is said with an icon and words', () => {
    for (const status of ['offline', 'failed'] as const) expect(draw(<SignInScreen status={status} onContinueWithGoogle={noop} onUseInviteLink={noop} />)).toMatch(/role="alert"><svg/);
  });
  it('STORY-133 AC13 the invite names the family once, in the large line, with the words of STORY-121', () => {
    const html = draw(<InviteScreen preview={{ familyName: 'Synthetic', inviterFirstName: 'Asha', memberCount: 4 }} onJoin={noop} onNotNow={noop} onRetry={noop} />);
    expect(text(html)).toContain('Invite to join family "Synthetic" Asha invited you. 4 people have joined. Join Not now This invite is for someone 18 or older.'.replaceAll('"', '&quot;'));
    expect(html.match(/Synthetic/g)).toHaveLength(1);
  });
  it('STORY-133 AC13 an invite that cannot be used is a page to read, with no card', () => {
    const html = draw(<InviteProblemScreen kind="expired" onBack={noop} />);
    expect(html).not.toContain('look-blank'); expect(html).toMatch(/<svg[^>]*look-icon[\s\S]*page-title-error"/);
    expect(draw(<InviteProblemScreen kind="member" onBack={noop} />)).not.toContain('page-title-error');
  });
});
