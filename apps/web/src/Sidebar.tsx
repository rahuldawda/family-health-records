import { useEffect, useRef, useState, type FocusEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './look/Icon.tsx';
import { initials } from './look/initials.ts';
import { navigate } from './router.ts';
import { chooseSidebar, useSidebarSmall } from './sidebar-state.ts';

/** The signed-in person, from what the app already holds: the name on their own profile and the email in their access token. Neither is stored, logged or put in an address or a tab title. */
export interface SidebarAccount { /** '' until the family has loaded. */ name: string; email: string | null; onSignOut: () => void }

const CHEVRONS = { hide: 'M11 6 5 12l6 6M19 6l-6 6 6 6', show: 'M5 6l6 6-6 6M13 6l6 6-6 6' };
const PERSON = 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-9 2.2-9 5.5V22h18v-2.5c0-3.3-4.6-5.5-9-5.5z';

/** The first letter as a reader of the script sees it (a vowel sign stays with its consonant), never a picture from Google. */
export function initialOf(name: string): string {
  const first = new Intl.Segmenter('en-IN', { granularity: 'grapheme' }).segment(name.trim())[Symbol.iterator]().next().value?.segment ?? '';
  return first.toLocaleUpperCase('en-IN');
}

// Each of these has its words in the page in both states, so the tip only repeats, for the eye, the name a screen reader already has.
const TIP_FOR = '.appnav-item, .calm-tab-link, .side-toggle, .side-account-button';

interface Tip { words: string; top: number; left: number }

/** The frame of the left sidebar (STORY-121): the navigation given as `children`, the button that hides or shows the words, and the account at the bottom (in Calm that button is at the top, with its words). Below 48rem it adds
    nothing and takes no box, so the bar at the bottom is the navigation alone. */
export function Sidebar({ account, off = false, wide, calm = false, children }: { account?: SidebarAccount | null; /** There is room for the sidebar. */ wide: boolean; calm?: boolean; /** Something is running that leaving the page would not stop: the sidebar is seen, not used. */ off?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const small = useSidebarSmall(calm) && wide;
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const entry = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const tipFor = (el: Element | null | undefined): void => {
    const at = !open ? el?.closest?.<HTMLElement>(small ? TIP_FOR : calm ? '.none' : '.side-toggle') : null;
    if (!at || !box.current) { setTip(null); return; }
    const r = at.getBoundingClientRect(); const b = box.current.getBoundingClientRect();
    setTip({ words: at.getAttribute('data-tip') ?? at.textContent ?? '', top: Math.round(r.top - b.top + r.height / 2), left: Math.floor(r.right - b.left) - 1 }); // one pixel over the button: no gap between the two for the pointer
  };
  const overTip = (el: EventTarget | null) => el instanceof Element && el.closest('.side-tip') !== null;
  // The pointer is on no button (it has left, or the sidebar has changed under it): a button that has the keyboard's focus keeps its tip.
  const onPointerLeave = () => { const at = document.activeElement; tipFor(at && box.current?.contains(at) && at.matches(':focus-visible') ? at : null); };
  const onPointerOver = (e: ReactPointerEvent) => {
    if (e.pointerType === 'touch' || overTip(e.target)) return;
    if ((e.target as Element).closest(TIP_FOR)) tipFor(e.target as Element); else onPointerLeave();
  };
  const onFocus = (e: FocusEvent) => { if (e.target.matches(':focus-visible')) tipFor(e.target); };

  useEffect(() => {
    if (!tip) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTip(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tip]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => { if (!entry.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const name = account?.name.trim() ?? '';
  const toggle = wide ? (
    <button type="button" className="side-toggle" data-testid="sidebar-toggle" aria-expanded={!small} onClick={() => { setTip(null); chooseSidebar(!small); }}>
      <span className="side-icon">{calm ? <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d={small ? CHEVRONS.show : CHEVRONS.hide} fill="none" stroke="currentColor" strokeWidth="2" /></svg> : <Icon name="panel-left" />}</span>
      <span className="side-words">{small ? t('sidebar.show') : t('sidebar.hide')}</span>
    </button>
  ) : null;
  return (
    <div
      ref={box} className="sidebar" data-small={small ? '' : undefined} data-open={open ? '' : undefined} inert={off && wide}
      onPointerOver={onPointerOver} onPointerLeave={onPointerLeave} onFocus={onFocus} onBlur={() => setTip(null)} onScrollCapture={() => setTip(null)}
    >
      {calm ? toggle : null}
      {children}
      {calm ? null : toggle}
      {wide && account ? (
        <div ref={entry} className="side-account" onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
          <button
            ref={button} type="button" className="side-account-button" data-testid="account-open" aria-expanded={open} aria-controls={open ? 'side-account-panel' : undefined}
            data-tip={name ? t('sidebar.accountOf', { name }) : undefined} onClick={() => { setTip(null); setOpen(!open); }}
          >
            <span className="side-icon"><span className="side-circle" aria-hidden="true">{name ? (calm ? initialOf(name) : initials(name)) : <svg viewBox="0 0 24 24" width="20" height="20" focusable="false"><path d={PERSON} fill="currentColor" /></svg>}</span></span>
            <span className="side-words">{name || t('sidebar.account')}</span>{name ? <span className="visually-hidden">{t('sidebar.accountAfter')}</span> : null}
          </button>
          {open ? (
            <div id="side-account-panel" className="side-panel" role="group" aria-label={t('sidebar.account')} data-testid="account-panel">
              {name ? <p className="side-panel-name" data-testid="account-name">{name}</p> : null}
              {account.email ? <p className="side-panel-email" data-testid="account-email">{account.email}</p> : null}
              <button type="button" className="side-panel-row" data-testid="account-settings" onClick={() => { setOpen(false); navigate('/settings'); }}>{t('home.settings')}</button>
              <button type="button" className="side-panel-row" data-testid="account-signout" onClick={() => { setOpen(false); account.onSignOut(); }}>{t('home.signOut')}</button>
            </div>
          ) : null}
        </div>
      ) : null}
      {tip ? <div className="side-tip" aria-hidden="true" data-testid="sidebar-tip" ref={(el) => { if (el) { el.style.top = `${tip.top}px`; el.style.left = `${tip.left}px`; } }}><span>{tip.words}</span></div> : null}
    </div>
  );
}
