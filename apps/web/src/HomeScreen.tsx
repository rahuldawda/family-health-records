import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export function HomeScreen() {
  const { t } = useTranslation();
  const title = t('home.title');
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <main className="home">
      <h1 className="home-title" data-testid="home-title">{title}</h1>
      <p className="home-tagline">{t('home.tagline')}</p>
      <p className="home-pages" data-testid="home-pages">{t('common.pages', { count: 2 })}</p>
    </main>
  );
}
