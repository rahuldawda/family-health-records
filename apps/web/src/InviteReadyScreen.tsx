import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';

export interface InviteReadyScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  link: string;
  /** 'YYYY-MM-DD'. */
  expiresOn: string;
  /** Draws the QR for exactly the value it is given (the link that is shown). */
  renderQr: (value: string) => ReactNode;
  /** "Copy link": copies the bare link. Return false when the browser refused. */
  onShare: () => void | boolean | Promise<void | boolean>;
  /** Absent where the list of open invites cannot be reached (STORY-110 AC16). */
  onSeeOpen?: () => void;
}

/** SI-8 Invite ready (web): the QR, the link, when it expires, "Works once", "Copy link". */
export function InviteReadyScreen(p: InviteReadyScreenProps) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const press = async () => { setCopy((await p.onShare()) === false ? 'failed' : 'copied'); };
  return (
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle>{t('signin.ready.title')}</PageTitle>
      <div className="invite-qr" role="img" data-testid="invite-qr" aria-label={t('signin.ready.qrAltWeb')}>{p.renderQr(p.link)}</div>
      <p className="invite-link" data-testid="invite-link">{p.link}</p>
      <p data-testid="invite-expires">{t('signin.ready.expires', { date: formatDate(p.expiresOn) })}</p>
      <p data-testid="invite-once">{t('signin.ready.once')}</p>
      <button type="button" className="btn btn-primary" data-testid="invite-share" aria-label={t('signin.ready.copy')} onClick={() => { void press(); }}>{copy === 'copied' ? t('signin.ready.copied') : t('signin.ready.copy')}</button>
      {/* STORY-122: the button shows "Copied"; its name stays "Copy link", so a screen reader hears it here */}
      <p role="status" className={copy === 'failed' ? 'note' : 'visually-hidden'}>{copy === 'failed' ? t('signin.ready.copyFailed') : copy === 'copied' ? t('signin.ready.copied') : ''}</p>
      {p.onSeeOpen ? <button type="button" className="btn btn-text" data-testid="invite-see-open" onClick={p.onSeeOpen}>{t('signin.ready.seeOpen')}</button> : null}
    </main>
  );
}
