import type { ReactElement, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon.tsx';

/** `says`: something the person should know. `warns`: something needs care. `offline`: there is no connection. `failed`: something did not work. */
export type NoticeKind = 'says' | 'warns' | 'offline' | 'failed';
const SIGN: Record<NoticeKind, IconName> = { says: 'circle-info', warns: 'circle-alert', offline: 'wifi-off', failed: 'circle-alert' };

export interface NoticeProps {
  kind?: NoticeKind;
  /** How a screen reader hears it when it comes. */ live?: 'status' | 'alert' | undefined; testId?: string | undefined; id?: string | undefined; children: ReactNode;
  /** The notice takes the focus when it comes. */ focusRef?: Ref<HTMLParagraphElement>;
}
/**
 * A line that tells something (components.md section 13): white, 48 high at least, 12 above and below, 16 at the sides, the sign and the words in the middle. Only the sign of `failed` has a colour. Calm keeps its own box and its
 * letter sign. It has no state of its own, so a screen that decides what is shown may also call it as a function.
 */
export function Notice({ kind = 'says', live, testId, id, focusRef, children }: NoticeProps): ReactElement {
  return <div className={kind === 'says' ? 'banner notice' : 'banner banner-error notice'} data-kind={kind}><Icon name={SIGN[kind]} /><p ref={focusRef} id={id} role={live} tabIndex={focusRef ? -1 : undefined} data-testid={testId}>{children}</p></div>;
}

export interface LoadFailedProps {
  /** Instead of "This did not load." */ words?: ReactNode; /** There is no connection: another sign. Where the notice at the top of the page says so, only "Try again" is seen here. */ offline?: boolean;
  /** `null`: it is not spoken by itself. */ live?: 'status' | 'alert' | null; testId?: string | undefined; /** On the words alone. */ wordsTestId?: string | undefined;
  /** Without it there is nothing to try again. */ onRetry?: (() => void) | undefined; retryTestId?: string | undefined; retryOff?: boolean | undefined;
  /** The page's own button instead of the one that `onRetry` gives. */ children?: ReactNode;
  /** Only how Calm draws it, which keeps its shapes: the button with a line or filled; `box`: filled, and the words in the box of a notice; `panel`: with a line, on the summary's panel. */ calm?: 'line' | 'filled' | 'box' | 'panel';
}
/** As `LoadFailed`, for a screen that puts its parts together itself. */
export function loadFailed(t: (key: string) => string, { words, offline = false, live = offline ? 'status' : 'alert', testId, wordsTestId, onRetry, retryTestId, retryOff, calm = 'line', children }: LoadFailedProps): ReactElement {
  const role = live ?? undefined;
  return (
    <div className={calm === 'panel' ? 'load-failed summary-state' : 'load-failed'} data-kind={offline ? 'offline' : 'failed'} role={testId ? role : undefined} data-testid={testId}>
      <div className={calm === 'box' ? 'load-failed__line banner banner-error' : 'load-failed__line'}><Icon name={offline ? 'wifi-off' : 'circle-alert'} /><p role={testId ? undefined : role} data-testid={wordsTestId}>{words ?? t('common.loadFailed')}</p></div>
      {onRetry ? <button type="button" className={calm === 'line' || calm === 'panel' ? 'btn btn-outlined' : 'btn btn-primary'} data-testid={retryTestId} aria-disabled={retryOff} onClick={onRetry}>{t('common.tryAgain')}</button> : null}
      {children}
    </div>
  );
}
/** What should be here did not load: the reason, and "Try again". One form for a page and for a part of one, and once on a page. */
export function LoadFailed(props: LoadFailedProps) {
  const { t } = useTranslation();
  return loadFailed(t, props);
}
