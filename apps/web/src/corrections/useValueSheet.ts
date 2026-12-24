import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The sheet of one value on a screen. It has its own history entry, so the browser's Back closes it, and nothing about it is in the address. When it closes, focus goes back to what opened it
 * (`from`), else to `fallback` when that is not on the screen any more.
 */
export function useValueSheet(fallback: string) {
  const [sheet, setSheet] = useState<{ valueId: string; from: string } | null>(null);
  const open = useCallback((valueId: string, from: string) => {
    history.pushState({ ...(history.state as object | null), fhrValue: true }, '');
    setSheet({ valueId, from });
  }, []);
  const close = useCallback(() => {
    if ((history.state as { fhrValue?: boolean } | null)?.fhrValue) history.back(); else setSheet(null);
  }, []);
  useEffect(() => {
    const on = () => { if (!(history.state as { fhrValue?: boolean } | null)?.fhrValue) setSheet(null); };
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const openedFrom = useRef<string | null>(null);
  useEffect(() => {
    if (sheet) { openedFrom.current = sheet.from; return; }
    if (!openedFrom.current) return;
    (document.querySelector<HTMLElement | SVGElement>(openedFrom.current) ?? document.querySelector<HTMLElement>(fallback))?.focus();
    openedFrom.current = null;
  }, [sheet, fallback]);
  return { sheet, open, close };
}
