import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { InviteLinkField } from './InviteLinkField.tsx';
import { GoogleMark } from './look/GoogleMark.tsx';
import { Icon } from './look/Icon.tsx';
import { Outside } from './look/Outside.tsx';

export type SignInStatus = 'idle' | 'busy' | 'offline' | 'cancelled' | 'failed' | 'again';
export interface SignInScreenProps {
  onContinueWithGoogle: () => void;
  onUseInviteLink: (value: string) => boolean | void;
  status?: SignInStatus;
}

/** SI-1 in the new look (STORY-133). One main action; no other sign-in method. A cancelled prompt looks exactly like idle (STORY-085 AC3). */
export function SignInScreen({ onContinueWithGoogle, onUseInviteLink, status = 'idle' }: SignInScreenProps) {
  const { t } = useTranslation();
  const [link, setLink] = useState(false);
  const id = useId();
  const busy = status === 'busy';
  const problem = status === 'offline' ? t('signin.status.offline') : status === 'failed' ? t('signin.status.failed') : null;
  return (
    <Outside>
      <PageTitle className="look-line" docTitle={t('home.title')}>{t('look.outside.line')}</PageTitle>
      {status === 'again' ? <p className="look-notice" role="status">{t('signin.status.again')}</p> : null}
      {problem ? <p className="look-notice look-state--error" role="alert"><Icon name="circle-alert" />{problem}</p> : null}
      <div className="look-acts">
        <button type="button" className="look-button look-button--google" data-testid="signin-google" aria-disabled={busy} onClick={() => { if (!busy) onContinueWithGoogle(); }}>
          {busy ? t('signin.status.loading') : t('signin.welcome.cta')}<GoogleMark />
        </button>
        <button type="button" className="look-button look-button--text" data-testid="signin-use-invite" aria-expanded={link} aria-controls={id} onClick={() => { const open = !link; setLink(open); if (open) requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid="invite-link-input"]')?.focus()); }}>{t('signin.welcome.useInvite')}</button>
      </div>
      <div className="look-fine"><p>{t('look.outside.ask')}</p><p>{t('signin.welcome.body2')}</p></div>
      <div id={id} className="look-outside__form" hidden={!link}><InviteLinkField onUseInviteLink={onUseInviteLink} /></div>
    </Outside>
  );
}
