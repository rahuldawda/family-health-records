import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { YourData, type YourDataProps } from './YourData.tsx';

/** STORY-110 AC7 (web): this page does not hold the current text, so it never asks for agreement (design contract STORY-110, 2). */
export function UpdateNeededScreen(p: { familyCanSee: boolean; onReload: () => void; onSignOut: () => void } & Omit<YourDataProps, 'busy'>) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  return (
    <main className="page">
      <PageHead><PageTitle testId="update-needed-title">{t('consent.update.titleWeb')}</PageTitle></PageHead>
      <p data-testid="update-needed-body">{t('consent.update.bodyWeb')}</p>
      {p.familyCanSee ? <p data-testid="consent-again-family">{t('consent.again.family')}</p> : null}
      <button type="button" className="btn btn-primary" data-testid="update-needed-get" aria-disabled={!online} aria-describedby={online ? undefined : 'update-offline'} onClick={() => { if (online) p.onReload(); }}>{t('consent.update.reload')}</button>
      {online ? null : <p id="update-offline" className="note">{t('family.needsConnection')}</p>}
      <p className="note" data-testid="update-needed-help">{t('consent.update.help')}</p>
      <button type="button" className="btn btn-text" data-testid="update-needed-signout" onClick={p.onSignOut}>{t('home.signOut')}</button>
      <YourData {...p} />
    </main>
  );
}
