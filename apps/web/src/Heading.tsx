import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** The page h1. It takes focus when the screen appears, so a screen reader announces the title first, and it sets the tab title (title + app name). */
export function PageTitle({ children, testId, className, data }: { children: ReactNode; testId?: string; className?: string; /** Extra data attributes of the h1 (data-<name>), for a screen whose tests read one. */ data?: Record<string, string> }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLHeadingElement>(null);
  const app = t('home.title');
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const text = ref.current?.textContent?.replace(/^!\s*/, '').trim();
    document.title = text && text !== app ? [text, app].join(' - ') : app;
  }, [app]);
  return <h1 ref={ref} tabIndex={-1} data-testid={testId} className={className ?? 'page-title'} {...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]))}>{children}</h1>;
}
