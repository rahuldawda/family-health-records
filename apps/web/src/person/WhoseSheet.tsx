import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChoicePerson } from '@fhr/core';

export interface WhoseSheetProps {
  /** Exactly what the server listed, own person first. The sheet never adds or removes a row; a child waiting and a withdrawn adult are listed but cannot be chosen. */
  people: ChoicePerson[];
  selectedId: string | null;
  /** Reports only: "Everyone" is selected. */
  everyone?: boolean;
  /** Reports only: the first row is "Everyone". */
  showEveryone?: boolean;
  status?: 'ready' | 'loading' | 'error';
  online?: boolean;
  onPick: (id: string) => void;
  onPickEveryone?: () => void;
  onClose: () => void;
  onRetry?: () => void;
}

const initialsOf = (name: string): string => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w[w.length - 1]?.[0] ?? '') : '')).toUpperCase();
};

/** CM-4 "Whose reports?" (S5-B4). A modal dialog: focus moves in (first on the selected row), Escape closes, and focus goes back to the person button. At 360 it is a full-width dialog, from 48 rem a popover 22 rem wide. */
export function WhoseSheet(p: WhoseSheetProps) {
  const { t } = useTranslation();
  const online = p.online ?? true;
  const status = p.status ?? 'ready';
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(p.onClose);
  useEffect(() => { closeRef.current = p.onClose; });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
      document.querySelector<HTMLElement>('[data-testid="whose-button"]')?.focus();
    };
  }, []);
  // First focus is the selected row (a deliberate exception to "first control first"); again when the list replaces "Loading".
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    (d.querySelector<HTMLElement>('[aria-current="true"]') ?? d.querySelector<HTMLElement>('[data-whose-row]') ?? d.querySelector<HTMLElement>('[data-testid="whose-close"]'))?.focus();
  }, [status]);

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-whose-row]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const next = rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    e.preventDefault();
    next?.focus();
  };
  const disabledOffline = (selected: boolean) => !online && !selected;
  const Selected = ({ id }: { id: string }) => <span className="whose-selected" data-testid={`whose-selected-${id}`}>{t('person.selected')}</span>;

  return (
    <dialog ref={ref} className="whose-sheet" data-testid="whose-sheet" aria-labelledby="whose-title" onCancel={(e) => { e.preventDefault(); closeRef.current(); }} onClick={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div className="whose-head">
        <h2 id="whose-title" data-testid="whose-title">{t('person.sheet.title')}</h2>
        <button type="button" className="btn btn-text whose-close" data-testid="whose-close" onClick={p.onClose}>{t('person.sheet.close')}</button>
      </div>
      {status === 'loading' ? <p role="status" data-testid="whose-loading">{t('person.loading')}</p> : null}
      {status === 'error' ? (
        <div role="alert" data-testid="whose-error">
          <p>{t('person.loadFailed')}</p>
          <button type="button" className="btn btn-primary" data-testid="whose-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
        </div>
      ) : null}
      {status === 'ready' ? (
        <ul className="whose-list" data-testid="whose-list" onKeyDown={onKeyDown}>
          {p.showEveryone ? (
            <li className="whose-everyone-li">
              <button type="button" className="whose-row" data-whose-row="" data-testid="whose-row-everyone" aria-current={p.everyone ? 'true' : undefined} aria-disabled={disabledOffline(p.everyone === true)} onClick={() => { if (disabledOffline(p.everyone === true)) return; if (p.everyone) p.onClose(); else p.onPickEveryone?.(); }}>
                <span className="whose-initials whose-groups" aria-hidden="true" />
                <span className="whose-text">
                  <strong>{t('person.everyone')}</strong>
                  <span className="note">{t('person.everyoneLine')}</span>
                  {disabledOffline(p.everyone === true) ? <span className="note" data-testid="whose-offline-reason-everyone">{t('family.needsConnection')}</span> : null}
                  {p.everyone ? <Selected id="everyone" /> : null}
                </span>
              </button>
            </li>
          ) : null}
          {p.people.map((x) => {
            const selected = !p.everyone && x.id === p.selectedId;
            const blocked = x.waiting === true || x.withdrawn === true;
            const off = disabledOffline(selected);
            const disabled = blocked || off;
            return (
              <li key={x.id}>
                <button
                  type="button" className="whose-row" data-whose-row="" data-testid={`whose-row-${x.id}`}
                  aria-current={selected ? 'true' : undefined} aria-disabled={disabled}
                  onClick={() => { if (selected) p.onClose(); else if (!disabled) p.onPick(x.id); }}
                >
                  <span className="whose-initials" aria-hidden="true">{initialsOf(x.name)}</span>
                  <span className="whose-text">
                    <strong>{x.name}</strong>
                    {x.isYou ? <span> {t('family.list.you')}</span> : null}
                    <span className="note"> {t('family.list.age', { age: x.age })}</span>
                    {x.waiting ? <span className="chip" data-testid={`whose-waiting-${x.id}`}>{t('family.list.waiting')}</span> : null}
                    {x.withdrawn ? <span className="chip" data-testid={`whose-withdrawn-${x.id}`}>{t('family.withdraw.chip')}</span> : null}
                    {off && !blocked ? <span className="note whose-reason" data-testid={`whose-offline-reason-${x.id}`}>{t('family.needsConnection')}</span> : null}
                    {selected ? <Selected id={x.id} /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </dialog>
  );
}
