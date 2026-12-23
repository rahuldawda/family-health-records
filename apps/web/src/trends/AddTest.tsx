import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_SERIES, addOptions, type Chart, type Series } from '@fhr/core';
import { wholeUnits } from '../Units.tsx';

export interface AddTestProps {
  chart: Chart; series: Series[]; online: boolean;
  onAdd: (code: string) => void;
  /** "Open its chart": the test on its own (a different unit cannot share this chart). */
  onOpenOwn: (code: string) => void;
  onClose: () => void;
}

/** TR-4: the "Add a test" dialog. Only tests with results for this person; another unit is listed with its reason and refused with the way out (A-Q13). One outer live region holds the messages. */
export function AddTest(p: AddTestProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const full = p.chart.series.length >= MAX_SERIES;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); document.querySelector<HTMLElement>('[data-testid="trend-add"]')?.focus(); };
  }, []);
  const options = addOptions(p.chart, p.series, query);
  const refusedName = refused ? options.find((o) => o.code === refused)?.name ?? '' : '';
  return (
    <dialog ref={ref} className="trend-add-sheet" data-testid="trend-add-sheet" aria-labelledby="trend-add-title" onCancel={(e) => { e.preventDefault(); p.onClose(); }}>
      <div className="trend-details-head">
        <h2 id="trend-add-title" data-testid="trend-add-title">{t('trends.add.title')}</h2>
        <button type="button" className="btn btn-outlined trend-close" data-testid="trend-add-close" onClick={p.onClose}>{t('trends.add.close')}</button>
      </div>
      <label className="field-label" htmlFor="trend-add-search">{t('trends.search')}</label>
      <input id="trend-add-search" type="search" className="field trend-search" data-testid="trend-add-search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="trend-add-live" role="status" aria-live="polite" data-testid="trend-add-live">
        {full ? <p data-testid="trend-limit">{t('trends.add.limit', { max: MAX_SERIES })}</p> : null}
        {refused ? (
          <>
            <p data-testid="trend-unit-refused">{wholeUnits(t('trends.add.refused', { test: refusedName }))}</p>
          </>
        ) : null}
      </div>
      {refused ? <button type="button" className="btn btn-outlined" data-testid="trend-open-own" onClick={() => p.onOpenOwn(refused)}>{t('trends.add.openOwn')}</button> : null}
      {options.length === 0 ? <p data-testid="trend-add-empty">{t('trends.add.empty')}</p> : (
        <ul className="trend-add-list">
          {options.map((o) => {
            const disabled = o.reason !== null;
            const pressed = o.onChart || chosen === o.code;
            return (
              <li key={o.code}>
                <button
                  type="button" className="trend-add-row" data-testid={`trend-add-row-${o.code}`} aria-pressed={disabled ? undefined : pressed}
                  aria-disabled={disabled ? 'true' : undefined}
                  onClick={() => { if (o.reason === 'different_unit') { setRefused(o.code); setChosen(null); } else if (disabled) { return; } else if (!o.onChart && !full) { setRefused(null); setChosen(o.code); } }}
                >
                  <span>{wholeUnits(o.name)}</span>
                  {disabled ? <span className="note" data-testid={`trend-add-reason-${o.code}`}>{o.reason === 'not_drawn' ? t('trends.add.notDrawn') : t('trends.add.differentUnit')}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button" className="btn btn-primary" data-testid="trend-add-confirm" aria-disabled={!p.online || !chosen || full ? 'true' : undefined}
        onClick={() => { if (p.online && chosen && !full) p.onAdd(chosen); }}
      >{p.online ? t('trends.add.confirm') : t('trends.offline')}</button>
    </dialog>
  );
}
