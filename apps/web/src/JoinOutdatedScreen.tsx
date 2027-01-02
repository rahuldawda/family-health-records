import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

/** STORY-110 design contract 2b (web): `redeem-invite` refused because this page shows a replaced consent text. There is no account and the invite was not used. */
export function JoinOutdatedScreen(p: { online: boolean; onReload: () => void; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle testId="update-needed-title">{t('consent.update.titleWeb')}</PageTitle></PageHead>
      <p role="status" data-testid="update-needed-not-joined">{t('consent.update.notJoined')}</p>
      <p data-testid="update-needed-body">{t('consent.update.joinBodyWeb')}</p>
      <p data-testid="update-needed-link">{t('consent.update.joinLink')}</p>
      <button type="button" className="btn btn-primary" data-testid="update-needed-get" aria-disabled={!p.online} onClick={() => { if (p.online) p.onReload(); }}>{t('consent.update.reload')}</button>
      {!p.online ? <p className="note">{t('family.needsConnection')}</p> : null}
      <p className="note" data-testid="update-needed-help">{t('consent.update.help')}</p>
      <button type="button" className="btn btn-text" data-testid="update-needed-back" onClick={p.onBack}>{t('common.back')}</button>
    </main>
  );
}
