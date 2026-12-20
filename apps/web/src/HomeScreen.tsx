import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { UploadFlow } from './UploadFlow.tsx';

/** Signed-in Home. Until the real Home arrives (Q1) it keeps the slice 1 content, plus the sign-out and settings controls. */
export function HomeScreen({ onSignOut, onOpenSettings }: { onSignOut?: () => void; onOpenSettings?: () => void } = {}) {
  const { t } = useTranslation();
  const title = t('home.title');
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <main className="home">
      <h1 className="home-title" data-testid="home-title">{title}</h1>
      <p className="home-tagline">{t('home.tagline')}</p>
      <UploadFlow />
      <p className="home-pages" data-testid="home-pages">{t('common.pages', { count: 2 })}</p>
      {onOpenSettings ? <button type="button" className="btn btn-outlined" data-testid="settings-open" onClick={onOpenSettings}>{t('home.settings')}</button> : null}
      {onSignOut ? <button type="button" className="btn btn-text" data-testid="signout-button" onClick={onSignOut}>{t('home.signOut')}</button> : null}
    </main>
  );
}
