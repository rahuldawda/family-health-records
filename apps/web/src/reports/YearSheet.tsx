import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { UNDATED } from '@fhr/core';

/** "Go to year" (DF-1) on a narrow window: a dialog listing every group the person has, the ones not loaded yet too. Focus moves to the current group's option; Escape closes and focus returns to the button. */
export function YearSheet(p: { years: string[]; current: string | null; onPick: (year: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(p.onClose);
  useEffect(() => { closeRef.current = p.onClose; });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    (d.querySelector<HTMLElement>('[aria-current="true"]') ?? d.querySelector<HTMLElement>('[data-year-option]'))?.focus();
    return () => {
      if (d.open) d.close();
      document.querySelector<HTMLElement>('[data-testid="reports-go-year"]')?.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="whose-sheet reports-sheet" data-testid="reports-years-sheet" role="dialog" aria-modal="true" aria-labelledby="reports-years-title" onCancel={(e) => { e.preventDefault(); closeRef.current(); }} onClick={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div className="whose-head">
        <h2 id="reports-years-title" data-testid="reports-years-title">{t('reports.yearsTitle')}</h2>
        <button type="button" className="btn btn-text whose-close reports-close" data-testid="reports-years-close" onClick={p.onClose}>{t('reports.yearsClose')}</button>
      </div>
      <ul className="whose-list">
        {p.years.map((y) => (
          <li key={y}>
            <button type="button" className="whose-row reports-year-option" data-year-option="" data-testid={`reports-years-option-${y}`} aria-current={y === p.current ? 'true' : undefined} onClick={() => p.onPick(y)}>
              {y === UNDATED ? t('reports.group.undated') : y}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
