import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** A screen that opens in place (the address stays, so the router scrolls nothing) starts at its top. `stay`: a row or a name is about to take the focus, and has to be in view. */
export function useTopOfPage(screen: unknown, stay = false): void {
  useEffect(() => { if (!stay) globalThis.scrollTo?.(0, 0); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The page h1. It takes focus when the screen appears, so a screen reader announces the title first, and it sets the tab title (title + app name). */
export function PageTitle({ children, testId, className, data, docTitle }: { children: ReactNode; /** The tab title instead of the heading's own words (a screen whose heading names a person, a report or health data: the title stays generic, the browser keeps it in its history and may send that to the browser's own account; STORY-096.tab-titles). */ docTitle?: string; testId?: string; className?: string; /** Extra data attributes of the h1 (data-<name>), for a screen whose tests read one. */ data?: Record<string, string> }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLHeadingElement>(null);
  const app = t('home.title');
  useEffect(() => {
    // This runs after the screen is already drawn. Someone already in a field stays there, or what they type is lost (STORY-092 AC4).
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '')) ref.current?.focus({ preventScroll: true });
    const text = docTitle ?? ref.current?.textContent?.replace(/^!\s*/, '').trim();
    document.title = text && text !== app ? [text, app].join(' - ') : app;
  }, [app, docTitle]);
  return <h1 ref={ref} tabIndex={-1} data-testid={testId} className={className ?? 'page-title'} {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{children}</h1>;
}
