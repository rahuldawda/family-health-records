import { useTranslation } from 'react-i18next';
import { onLinkClick } from '../router.ts';

/** The last line of a page with values or the card (components.md section 5): the short words, and the way to the whole text. Calm, print and the step at the start keep the whole text (DisclaimerFooter). */
export function Disclaimer() {
  const { t } = useTranslation();
  return <p className="look-disclaimer" data-testid="disclaimer-footer">{t('look.disclaimer')} <a className="look-link" href="/settings/about" data-testid="disclaimer-more" onClick={onLinkClick('/settings/about')}>{t('look.readMore')}</a></p>;
}
