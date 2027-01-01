import { useTranslation } from 'react-i18next';
import type { UiMode } from '@fhr/core';
import { useAppearanceLine } from './AppearanceChoice.tsx';
import { PageTitle } from './Heading.tsx';
import { navigate, onLinkClick } from './router.ts';
import { RowChevron } from './RowChevron.tsx';
import { useLaptop } from './sidebar-state.ts';

export function SettingsScreen({ uiMode = 'standard', onSignOut, showLeave = false, roleLoading = false }: { uiMode?: UiMode; onSignOut?: () => void; /** Calm only: "Leave the family" (CM-5, STORY-068), for a role that may leave. */ showLeave?: boolean; /** Calm only: the role is still being read. The rows from Leave the family down wait, so nothing moves under a finger once it is known. */ roleLoading?: boolean } = {}) {
  const { t } = useTranslation();
  const appearance = useAppearanceLine();
  const laptop = useLaptop(); // no More there (STORY-128)
  return (
    <main className="page">
      <PageTitle>{t('settings.title')}</PageTitle>
      <ul className="rows">
        <li>
          <a className="row" href="/settings/look" data-testid="settings-look" onClick={onLinkClick('/settings/look')}>
            <span className="row-text"><span>{t('calm.look.row')}</span><span className="note" data-testid="settings-look-current">{uiMode === 'calm' ? t('calm.look.current.calm') : t('calm.look.current.standard')}</span><span className="note" data-testid="settings-look-appearance">{appearance}</span></span>
            <RowChevron />
          </a>
        </li>
        <li><a className="row" href="/settings/privacy" data-testid="settings-your-privacy" onClick={onLinkClick('/settings/privacy')}>{t('settings.yourPrivacy')}<RowChevron /></a></li>
        {roleLoading ? <li><p className="note" role="status" data-testid="settings-role-loading">{t('common.loading')}</p></li> : null}
        {showLeave && !roleLoading ? <li><a className="row" href="/family/leave" data-testid="settings-leave" onClick={onLinkClick('/family/leave')}>{t('family.list.leave.label')}<RowChevron /></a></li> : null}
        <li><a className="row" href="/settings/about" data-testid="settings-about" onClick={onLinkClick('/settings/about')}>{t('settings.about')}<RowChevron /></a></li>
      </ul>
      {onSignOut && !roleLoading ? <button type="button" className="btn btn-text" data-testid="signout-button" onClick={onSignOut}>{t('home.signOut')}</button> : null}
      {roleLoading ? null : <button type="button" className="btn btn-text" data-testid="settings-back" onClick={() => navigate(uiMode === 'calm' || laptop ? '/' : '/more')}>{t('common.back')}</button>}
    </main>
  );
}
