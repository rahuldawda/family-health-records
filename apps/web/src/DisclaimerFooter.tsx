import { useTranslation } from 'react-i18next';
import { DISCLAIMER_KEY } from '@fhr/ui';

/** The disclaimer footer (STORY-090, NAVIGATION 11.3): the last element of the scrolling content, plain text that wraps. Its look is in styles.css, from the tokens. */
export function DisclaimerFooter({ mode = 'standard' }: { mode?: 'standard' | 'calm' | 'doctor' }) {
  const { t } = useTranslation();
  return <p className={mode === 'standard' ? 'disclaimer-footer' : `disclaimer-footer disclaimer-footer--${mode}`} data-testid="disclaimer-footer">{t(DISCLAIMER_KEY)}</p>;
}
