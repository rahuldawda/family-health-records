import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { InviteLinkField } from './InviteLinkField.tsx';
import { onLinkClick } from './router.ts';

export type SignInStatus = 'idle' | 'busy' | 'offline' | 'cancelled' | 'failed' | 'again' | 'signed_out';
export interface SignInScreenProps {
  onContinueWithGoogle: () => void;
  onUseInviteLink: (value: string) => boolean | void;
  status?: SignInStatus;
}

/** SI-1. One main action; no other sign-in method. A cancelled prompt looks exactly like idle (STORY-085 AC3). */
export function SignInScreen({ onContinueWithGoogle, onUseInviteLink, status = 'idle' }: SignInScreenProps) {
  const { t } = useTranslation();
  const busy = status === 'busy';
  return (
    <main className="page">
      <PageTitle>{t('signin.welcome.title')}</PageTitle>
      <p>{t('signin.welcome.body1')}</p>
      <p>{t('signin.welcome.body2')}</p>
      <p>{t('signin.welcome.body3')}</p>
      {status === 'again' ? <p className="banner" role="status">{t('signin.status.again')}</p> : null}
      {status === 'signed_out' ? <p className="banner" role="status">{t('signin.status.signedOut')}</p> : null}
      {status === 'offline' ? <p className="banner banner-error" role="alert">{t('signin.status.offline')}</p> : null}
      {status === 'failed' ? <p className="banner banner-error" role="alert">{t('signin.status.failed')}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="signin-google" aria-disabled={busy} onClick={() => { if (!busy) onContinueWithGoogle(); }}>
        {busy ? t('signin.status.loading') : t('signin.welcome.cta')}
      </button>
      <InviteLinkField onUseInviteLink={onUseInviteLink} />
      <p><a className="link" href="/privacy" data-testid="signin-privacy-link" onClick={onLinkClick('/privacy')}>{t('signin.welcome.privacy')}</a></p>
    </main>
  );
}
