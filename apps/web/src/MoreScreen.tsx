import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';
import { onLinkClick } from './router.ts';
import { RowChevron } from './RowChevron.tsx';

/** The More page (NAVIGATION section 4): the rows that exist in this build, in the design's order: Family, Activity, Settings. */
export function MoreScreen() {
  const { t } = useTranslation();
  const row = (path: string, id: string, label: string) => <li><a className="row" href={path} data-testid={id} onClick={onLinkClick(path)}>{label}<RowChevron /></a></li>;
  return (
    <main className="page">
      <PageHead><PageTitle testId="more-title">{t('nav.moreTitle')}</PageTitle></PageHead>
      <ul className="rows">
        {row('/family', 'more-family', t('nav.family'))}
        {row('/activity', 'more-activity', t('nav.activity'))}
        {row('/settings', 'more-settings', t('home.settings'))}
      </ul>
    </main>
  );
}
