import { useTranslation } from 'react-i18next';
import { DISCLAIMER_KEY } from '@fhr/ui';
import { onLinkClick } from './router.ts';

/** The disclaimer footer (STORY-090, NAVIGATION 11.3): the last element of the scrolling content, plain text that wraps. Its look is in styles.css, from the tokens. */
export function DisclaimerFooter({ mode = 'standard' }: { mode?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  // Calm has the short words of the look, and the way to the whole text (compliance, 1 January 2027, part 1)
  if (mode === 'calm') return <p className="disclaimer-footer disclaimer-footer--calm" data-testid="disclaimer-footer">{t('look.disclaimer')} <a className="look-link" href="/settings/about" data-testid="disclaimer-more" onClick={onLinkClick('/settings/about')}>{t('look.readMore')}</a></p>;
  return <p className={mode === 'standard' ? 'disclaimer-footer' : `disclaimer-footer disclaimer-footer--${mode}`} data-testid="disclaimer-footer">{t(DISCLAIMER_KEY)}</p>;
}
