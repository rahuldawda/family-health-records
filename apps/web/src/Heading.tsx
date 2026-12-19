import { useEffect, useRef, type ReactNode } from 'react';

/** The page h1. It takes focus when the screen appears, so a screen reader announces the title first (design: keyboard flow). */
export function PageTitle({ children, testId, className }: { children: ReactNode; testId?: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h1 ref={ref} tabIndex={-1} data-testid={testId} className={className ?? 'page-title'}>{children}</h1>;
}
