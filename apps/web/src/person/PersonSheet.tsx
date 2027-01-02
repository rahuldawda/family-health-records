import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../look/Notice.tsx';
import { goneDismissMs, type ChoicePerson } from '@fhr/core';
import { Icon } from '../look/Icon.tsx';

const SP = ' ';

export interface PersonSheetProps {
  /** Exactly what the server listed, own person first. The sheet never adds or removes a row; a child waiting and a withdrawn adult are listed but cannot be chosen. */
  people: ChoicePerson[];
  selectedId: string | null;
  /** Reports only: "Everyone" is selected. */
  everyone?: boolean;
  /** Reports only: the first row is "Everyone". */
  showEveryone?: boolean;
  status?: 'ready' | 'loading' | 'error';
  /** The device has no connection: every row but the selected one is disabled and says "Needs a connection". */
  offline?: boolean;
  onPick: (id: string) => void;
  onPickEveryone?: () => void;
  onClose: () => void;
  onRetry?: () => void;
  /** Settings and Activity under the people (on a phone in the Standard look, STORY-133). */
  onAccount?: ((to: 'settings' | 'activity') => void) | undefined;
}

const initialsOf = (name: string): string => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w[w.length - 1]?.[0] ?? '') : '')).toUpperCase();
};

/**
 * STORY-058: the head stays in view, so a row reached by keyboard is scrolled clear of it, with 8 px for the focus ring. It runs at once, in the handler that moved the focus:
 * a later frame could run after the person has scrolled and pull the list back, and ":focus-visible" is not a safe way to know that a key was used.
 */
function reveal(sheet: HTMLElement, row: HTMLElement): void {
  const head = sheet.querySelector('.whose-head');
  if (!head) return;
  const box = sheet.getBoundingClientRect();
  const below = row.getBoundingClientRect().bottom + 8 - Math.min(box.bottom, window.innerHeight);
  if (below > 0) sheet.scrollTop += Math.ceil(below);
  // after the bottom, so that a row taller than the room left shows its start
  const under = Math.max(box.top, head.getBoundingClientRect().bottom) + 8 - row.getBoundingClientRect().top;
  if (under > 0) sheet.scrollTop -= Math.ceil(under);
}

function Selected({ id }: { id: string }) {
  const { t } = useTranslation();
  return <span className="whose-selected" data-testid={`whose-selected-${id}`}>{t('person.selected')}</span>;
}

/** CM-4 "Whose reports?" (S5-B4). A modal dialog: focus moves in (first on the selected row), Escape closes, and focus goes back to the person button. At 360 it is a full-width dialog, from 48 rem a popover 22 rem wide. */
export function PersonSheet(p: PersonSheetProps) {
  const { t } = useTranslation();
  const online = !(p.offline ?? false);
  const status = p.status ?? 'ready';
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(p.onClose);
  useEffect(() => { closeRef.current = p.onClose; });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    // STORY-058: the head's height, for the rows' scroll margin (styles.css). It changes when the text size or the width does.
    const head = d.querySelector<HTMLElement>('.whose-head');
    const measure = () => { if (head) d.style.setProperty('--whose-head-h', `${head.offsetHeight}px`); };
    measure();
    const heights = head && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (head) heights?.observe(head);
    // From 48 rem the sheet is a popover under the button (set through the CSSOM, which the page's CSP allows; no inline style attribute in the markup).
    const btn = document.querySelector<HTMLElement>('[data-testid="whose-button"]');
    if (btn && window.matchMedia('(min-width: 48rem)').matches) {
      const r = btn.getBoundingClientRect();
      // STORY-058: the stylesheet uses the same value for the top and for the height that is left, so a long list scrolls inside the window.
      d.style.setProperty('--whose-top', `${Math.round(r.bottom + 8)}px`);
      d.style.insetInlineStart = `${Math.max(8, Math.round(Math.min(r.left, window.innerWidth - d.offsetWidth - 8)))}px`;
    }
    return () => {
      heights?.disconnect();
      if (d.open) d.close();
      document.querySelector<HTMLElement>('[data-testid="whose-button"]')?.focus();
    };
  }, []);
  // First focus is the selected row (a deliberate exception to "first control first"); again when the list replaces "Loading".
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const first = d.querySelector<HTMLElement>('[aria-current="true"]') ?? d.querySelector<HTMLElement>('[data-whose-row]') ?? d.querySelector<HTMLElement>('[data-testid="whose-close"]');
    first?.focus();
    if (first?.matches('[data-whose-row]')) reveal(d, first);
  }, [status]);

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-whose-row]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const next = rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    e.preventDefault();
    if (!next) return;
    next.focus({ preventScroll: true });
    reveal(e.currentTarget.closest('dialog')!, next);
  };
  const disabledOffline = (selected: boolean) => !online && !selected;
  // Tab: the browser has moved the focus by the time the key comes up. Its own scroll may come before or after (WebKit: from a timer); the rows' scroll margin keeps both clear of the head.
  const onKeyUp = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Tab' && (e.target as Element).matches('[data-whose-row]')) reveal(e.currentTarget, e.target as HTMLElement);
  };

  return (
    <dialog ref={ref} className="whose-sheet" data-testid="whose-sheet" role="dialog" aria-modal="true" aria-labelledby="whose-title" onKeyUp={onKeyUp} onScroll={(e) => e.currentTarget.toggleAttribute('data-scrolled', e.currentTarget.scrollTop > 0)} onCancel={(e) => { e.preventDefault(); closeRef.current(); }} onClick={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div className="whose-head">
        <h2 id="whose-title" data-testid="whose-title">{t('person.sheet.title')}</h2>
        <button type="button" className="btn btn-text whose-close" data-testid="whose-close" onClick={p.onClose}>{t('person.sheet.close')}</button>
      </div>
      {status === 'loading' ? <p role="status" data-testid="whose-loading">{t('person.loading')}</p> : null}
      {status === 'error' ? (
        <LoadFailed calm="filled" testId="whose-error" retryTestId="whose-retry" onRetry={p.onRetry} />
      ) : null}
      {status === 'ready' ? (
        <ul className="whose-list" data-testid="whose-list" onKeyDown={onKeyDown}>
          {p.showEveryone ? (
            <li className="whose-everyone-li">
              <button type="button" className="whose-row" data-whose-row="" data-testid="whose-row-everyone" aria-current={p.everyone ? 'true' : undefined} aria-disabled={disabledOffline(p.everyone === true)} onClick={() => { if (disabledOffline(p.everyone === true)) return; if (p.everyone) p.onClose(); else p.onPickEveryone?.(); }}>
                <span className="whose-initials whose-groups" aria-hidden="true" />
                <span className="whose-text">
                  <strong>{t('person.everyone')}</strong>
                  {disabledOffline(p.everyone === true) ? <span className="note" data-testid="whose-offline-reason-everyone">{t('family.needsConnection')}</span> : null}
                  {p.everyone ? <Selected id="everyone" /> : null}
                </span>
                {p.everyone ? <Icon name="check" /> : null}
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
                  {selected ? <Icon name="check" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {p.onAccount ? (
        <ul className="look-lines whose-account">
          <li><button type="button" className="look-line-row" data-testid="whose-settings" onClick={() => p.onAccount!('settings')}><Icon name="settings" /><span>{t('home.settings')}</span><Icon name="chevron-right" small /></button></li>
          <li><button type="button" className="look-line-row" data-testid="whose-activity" onClick={() => p.onAccount!('activity')}><Icon name="history" /><span>{t('nav.activity')}</span><Icon name="chevron-right" small /></button></li>
        </ul>
      ) : null}
    </dialog>
  );
}

/** The person button of Home, Reports and Trends: "Showing: <name> (you)" or "Showing: Everyone". The accessible name is its text; expanded is set while the sheet is open. Long names wrap. */
export function WhoseButton(p: { name: string; isYou?: boolean; everyone?: boolean; /** An id on the name itself. */ nameId?: string | undefined; /** The name alone: `page` is the page's title, `beside` stands beside one. The button is still named "Showing: <name>". */ place?: 'page' | 'beside' | undefined; expanded: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const label = p.everyone ? t('person.showingEveryone') : p.isYou ? t('person.showingYou', { name: p.name }) : t('person.showing', { name: p.name });
  if (p.place) {
    // the name alone for the eye; a screen reader hears "Showing: <name> (you)", which has the words on the screen in it
    return <button type="button" className={p.place === 'page' ? 'look-title look-title--button' : 'look-button look-button--text look-name'} data-testid="whose-button" aria-label={label} aria-haspopup="dialog" aria-expanded={p.expanded} onClick={p.onOpen}><span data-testid="whose-name">{p.everyone ? t('person.everyone') : p.nameId ? <span data-testid={p.nameId}>{p.name}</span> : p.name}{p.isYou && !p.everyone ? <span className="visually-hidden">{SP}{t('family.list.you')}</span> : null}</span><Icon name="chevron-down" small /></button>;
  }
  return (
    <button type="button" className="btn btn-outlined whose-button" data-testid="whose-button" aria-haspopup="dialog" aria-expanded={p.expanded} aria-label={label} onClick={p.onOpen}>
      {p.everyone ? <span className="whose-initials whose-groups" aria-hidden="true" /> : <span className="whose-initials" aria-hidden="true" data-initials={initialsOf(p.name)} />}
      <span className="whose-name" data-testid="whose-name">{p.everyone ? t('person.everyone') : p.isYou ? <>{p.name}<span className="whose-you">{SP}{t('family.list.you')}</span></> : p.name}</span>
      <span className="whose-arrow" aria-hidden="true" />
    </button>
  );
}

/** The "person gone" message: one nameless string, announced, dismissible with a labelled text button, hidden by itself (8 s here; paused while the pointer or focus is on it). */
export function WhoseGone({ onDismiss, ms = goneDismissMs(false), live = true }: { onDismiss: () => void; ms?: number; /** False inside a screen that already has one outer live region (the Trends tab): no role of its own, so it is announced once. */ live?: boolean }) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  const done = useRef(onDismiss);
  useEffect(() => { done.current = onDismiss; });
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(() => done.current(), ms);
    return () => clearTimeout(id);
  }, [paused, ms]);
  return (
    <div className="whose-gone" role={live ? 'status' : undefined} data-testid="whose-gone" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span>{t('person.gone')}</span>
      <button type="button" className="btn btn-text whose-gone-dismiss" data-testid="whose-gone-dismiss" onClick={onDismiss}>{t('common.dismiss')}</button>
    </div>
  );
}

/** "We could not remember your choice." under the button when a pick could not be saved (the tab switched for this session anyway). */
export function WhoseNotSaved({ live = true, unsure }: { live?: boolean; /** No answer and the choice could not be read: it only may not be remembered. */ unsure?: boolean } = {}) {
  const { t } = useTranslation();
  return <p className="note whose-not-saved" role={live ? 'status' : undefined} data-testid="whose-not-saved">{unsure ? t('person.unsure') : t('person.notSaved')}</p>;
}
