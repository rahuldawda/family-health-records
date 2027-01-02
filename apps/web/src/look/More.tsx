import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';

/** The three dots at the end of a page's top line: what is seldom needed, in a white box under the button. Escape or a press outside closes it. */
export function More({ children, testId }: { children: ReactNode; testId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={box} className="look-more">
      <button ref={button} type="button" className="look-back look-more__button" data-testid={testId} aria-label={t('nav.more')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="ellipsis" /></button>
      {/* in the page while closed, so what it says is found by a reader that lists the page */}
      <div id={id} className="look-pop look-more__box" hidden={!open}>{children}</div>
    </div>
  );
}
