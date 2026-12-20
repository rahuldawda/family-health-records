import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { navigate, type RouteName } from './router.ts';

/** The app frame: Home and More (Reports and Trends arrive in later slices), as a bottom bar or a left rail. */
export function AppNav({ route, children }: { route: RouteName; children: ReactNode }) {
  const { t } = useTranslation();
  const moreActive = route !== 'home';
  return (
    <div className="has-nav">
      {children}
      <nav className="appnav" aria-label={t('nav.more')}>
        <button type="button" className="appnav-item" data-testid="nav-home" aria-current={moreActive ? undefined : 'page'} onClick={() => navigate('/')}>{t('nav.home')}</button>
        <button type="button" className="appnav-item" data-testid="nav-more" aria-current={moreActive ? 'page' : undefined} onClick={() => navigate('/more')}>{t('nav.more')}</button>
      </nav>
    </div>
  );
}
