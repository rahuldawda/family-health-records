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

/**
 * The same line inside the `main` of a page that Standard and Calm both draw: the way back, then the page's `PageTitle`, then what can be done. In Standard it has the arrow and stands where `PageTop` stands; Calm keeps
 * its word "Back" above the title. A page without a way back has the line too, so every title stands at one height.
 */
export function PageHead({ children, onBack, backTestId, backWords, backOff, actions }: {
  /** The page's `PageTitle`. */ children: ReactNode;
  onBack?: (() => void) | undefined; backTestId?: string; /** "Back to the list": where it names the page it goes to, the words are seen beside the arrow, in a line above the title. */ backWords?: string; /** Seen, and not to be used now. */ backOff?: boolean | undefined; actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const names = backWords !== undefined && backWords !== t('common.back');
  return (
    <header className="page-head">
      {onBack ? <button type="button" className={names ? 'btn btn-text btn-back btn-back--words' : 'btn btn-text btn-back'} data-testid={backTestId} aria-disabled={backOff} onClick={() => { if (!backOff) onBack(); }}><Icon name="arrow-left" /><span className="btn-back__words">{backWords ?? t('common.back')}</span></button> : null}
      {children}
      {actions}
    </header>
  );
}
