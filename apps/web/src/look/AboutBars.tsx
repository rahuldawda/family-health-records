import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';

/** The "?" beside "Out of range" and what it opens (components.md section 4). Escape or a press outside closes it. */
export function AboutBars() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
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
    <span ref={box} className="look-about">
      <button ref={button} type="button" className="look-icon-button" data-testid="about-bars" aria-label={t('look.about')} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><Icon name="circle-help" small /></button>
      {open ? <span id={id} className="look-pop" role="status" data-testid="about-bars-text">{t('look.bars')}</span> : null}
    </span>
  );
}
