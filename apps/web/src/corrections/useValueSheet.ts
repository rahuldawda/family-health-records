// STORY-114: the sheet of one value, for the screens that open it (a chart, a report's list). Its own history entry makes the browser's Back close it; nothing about it is in the address.
import { useCallback, useEffect, useRef, useState } from 'react';

type Entry = { fhrValue?: boolean } | null;

/** `fallback` takes focus when the button that opened the sheet is gone, or is not shown (the value left this screen's list, or its new number is still being read). */
export function useValueSheet(fallback: string) {
  const [sheet, setSheet] = useState<{ valueId: string; from: string } | null>(null);
  const open = useCallback((valueId: string, from: string) => {
    history.pushState({ ...(history.state as object | null), fhrValue: true }, '');
    setSheet({ valueId, from });
  }, []);
  const close = useCallback(() => {
    if ((history.state as Entry)?.fhrValue) history.back(); else setSheet(null);
  }, []);
  useEffect(() => {
    const on = () => { if (!(history.state as Entry)?.fhrValue) setSheet(null); };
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
  return { sheet, open, close };
}
