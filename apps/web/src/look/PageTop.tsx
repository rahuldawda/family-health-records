import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';

/** The one line at the top of a page (components.md section 9): an arrow back where the page has a place to go back to, the title, what belongs to it in quieter words, and at the end what can be done. */
export function PageTop({ heading, onBack, backTestId, children, actions }: {
  /** The page's `PageTitle`, with the class of its size (`look-top__title`, and `--large` or `--plain`). It is written where the page is, so that the tab's title can be looked at there (STORY-096.tab-titles). */ heading: ReactNode;
  onBack?: (() => void) | undefined; backTestId?: string; /** Beside the title. */ children?: ReactNode; actions?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className="look-top">
      {onBack ? <button type="button" className="look-back" data-testid={backTestId} aria-label={t('common.back')} onClick={onBack}><Icon name="arrow-left" /></button> : null}
      {heading}
      {children}
      <span className="look-top__space" />
      {actions}
    </header>
  );
}
