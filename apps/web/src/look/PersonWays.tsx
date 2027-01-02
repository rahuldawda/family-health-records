import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon.tsx';

export type PersonWay = 'home' | 'reports' | 'emergency';
/** The ways from a person to their results, reports and emergency card (STORY-133), as rows of a list. */
export function PersonWayRows({ onShow }: { onShow: (what: PersonWay) => void }) {
  const { t } = useTranslation();
  const way = (what: PersonWay, icon: IconName, words: string) => <li><button type="button" className="look-line-row" data-testid={`family-to-${what}`} onClick={() => onShow(what)}><Icon name={icon} /><span>{words}</span><Icon name="chevron-right" small /></button></li>;
  return <>{way('home', 'house', t('look.family.results'))}{way('reports', 'file-text', t('reports.title'))}{way('emergency', 'id-card', t('emergency.whoseTitle'))}</>;
}
