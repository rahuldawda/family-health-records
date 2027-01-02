// STORY-127: leaving the page with ticks that are not saved: a link, a tab of the app, Back and closing the window ask first. The ticks are in memory only, so leaving loses them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { setLeaveHold } from '../../router.ts';

/**
 * `dirty`: there is something to lose. `ask` is set while the question is open: `go` is what the person wanted to do. `leave(go)` is for the page's own Back. The browser's Back is undone by
 * the router, so that "Stay" stays.
 */
export function useLeaveGuard(dirty: boolean): { ask: (() => void) | null; leave: (go: () => void) => void; stay: () => void; goOn: () => void } {
  const [ask, setAsk] = useState<(() => void) | null>(null);
  const open = useRef(false);
  const hold = useCallback((go: () => void): boolean => {
    if (!open.current) return false;
    setAsk(() => go);
    return true;
  }, []);
  useEffect(() => {
    open.current = dirty;
    if (!dirty) return;
    setLeaveHold(hold);
    const closing = (e: BeforeUnloadEvent) => { if (open.current) e.preventDefault(); };
    window.addEventListener('beforeunload', closing);
    return () => { open.current = false; setLeaveHold(null); window.removeEventListener('beforeunload', closing); };
  }, [dirty, hold]);
  const stay = useCallback(() => setAsk(null), []);
  const goOn = useCallback(() => { open.current = false; const go = ask; setAsk(null); go?.(); }, [ask]);
  const leave = useCallback((go: () => void) => { if (!hold(go)) go(); }, [hold]);
  return { ask, leave, stay, goOn };
}
