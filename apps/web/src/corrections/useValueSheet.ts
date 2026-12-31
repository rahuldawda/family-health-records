// STORY-114: the sheet of one value, for the screens that open it (a chart, a report's list). Its own history entry makes the browser's Back close it; nothing about it is in the address.
import { useCallback, useEffect, useRef, useState } from 'react';

type Entry = { fhrValue?: boolean } | null;
/** The history entry the page stands on. */
const here = (): string => `${location.pathname}${location.search} ${JSON.stringify(history.state)}`;

/** `fallback` takes focus when the button that opened the sheet is gone, or is not shown (the value left this screen's list, or its new number is still being read). */
export function useValueSheet(fallback: string) {
  const [sheet, setSheet] = useState<{ valueId: string; from: string } | null>(null);
  // the entry under the sheet's own, and whether the sheet is saving: Back is off then, because closing the sheet would lose the answer and the old number would stay on the screen
  const under = useRef('');
  const saving = useRef(false);
  const onSaving = useCallback((on: boolean) => { saving.current = on; }, []);
  const open = useCallback((valueId: string, from: string) => {
    under.current = here();
    history.pushState({ ...(history.state as object | null), fhrValue: true }, '');
    setSheet({ valueId, from });
  }, []);
  const close = useCallback(() => {
    if ((history.state as Entry)?.fhrValue) history.back(); else setSheet(null);
  }, []);
  useEffect(() => {
    const on = () => {
      if ((history.state as Entry)?.fhrValue) return;
      // only a plain Back is taken back; someone who went further, to another page, is let go
      if (saving.current && here() === under.current) { history.forward(); return; }
      setSheet(null);
    };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  // focus goes back to what opened the sheet
  const openedFrom = useRef<string | null>(null);
  useEffect(() => {
    if (sheet) { openedFrom.current = sheet.from; return; }
    if (!openedFrom.current) return;
    const from = document.querySelector<HTMLElement | SVGElement>(openedFrom.current);
    from?.focus();
    if (!from || document.activeElement !== from) document.querySelector<HTMLElement>(fallback)?.focus();
    openedFrom.current = null;
  }, [sheet, fallback]);
  return { sheet, open, close, onSaving };
}
