import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { Icon } from './Icon.tsx';

/** The one line at the top of a page (components.md section 9): an arrow back where the page has a place to go back to, the title, what belongs to it in quieter words, and at the end what can be done. */
export function PageTop({ title, testId, docTitle, plain = false, large = false, onBack, backTestId, children, actions }: {
  title: ReactNode; testId?: string; docTitle?: string; /** The title in the text font: the page's large name stands elsewhere (the emergency card). */ plain?: boolean; /** The larger title of a phone's first pages; the same as the others on a laptop. */ large?: boolean;
  onBack?: (() => void) | undefined; backTestId?: string; /** Beside the title. */ children?: ReactNode; actions?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className="look-top">
      {onBack ? <button type="button" className="look-back" data-testid={backTestId} aria-label={t('common.back')} onClick={onBack}><Icon name="arrow-left" /></button> : null}
      <PageTitle testId={testId} docTitle={docTitle} className={plain ? 'look-top__title look-top__title--plain' : large ? 'look-top__title look-top__title--large' : 'look-top__title'}>{title}</PageTitle>
      {children}
      <span className="look-top__space" />
      {actions}
    </header>
  );
}
