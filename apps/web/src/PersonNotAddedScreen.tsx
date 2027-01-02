import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

/** STORY-110 design contract 2a (web): `create-profile` refused because this page shows an older consent text. Never "Try again": the server would refuse it again. */
export function PersonNotAddedScreen(p: { name: string; isOwner: boolean; online: boolean; onReload: () => void; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle testId="update-needed-title">{t('consent.update.titleWeb')}</PageTitle></PageHead>
      <p role="status" data-testid="update-needed-not-saved">{t('family.agree.notSaved', { name: p.name })}</p>
      <p data-testid="update-needed-body">{t('consent.update.addBodyWeb', { name: p.name })}</p>
      <button type="button" className="btn btn-primary" data-testid="update-needed-get" aria-disabled={!p.online} onClick={() => { if (p.online) p.onReload(); }}>{t('consent.update.reload')}</button>
      {!p.online ? <p className="note">{t('family.needsConnection')}</p> : null}
      {!p.isOwner ? <p className="note" data-testid="update-needed-help">{t('consent.update.help')}</p> : null}
      <button type="button" className="btn btn-text" data-testid="update-needed-back" onClick={p.onBack}>{t('common.back')}</button>
    </main>
  );
}
