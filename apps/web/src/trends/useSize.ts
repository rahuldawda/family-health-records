import { useEffect, useRef, useState } from 'react';

/** The width of an element (and the window), kept in state. Layout only: nothing is stored. Before the first measurement the default is used. */
export function useWidth<T extends HTMLElement>(fallback = 360): [React.RefObject<T | null>, number, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(fallback);
  const [win, setWin] = useState(typeof window === 'undefined' ? fallback : window.innerWidth);
  useEffect(() => {
    const el = ref.current;
    const read = () => { if (el) { const next = Math.floor(el.getBoundingClientRect().width); if (next > 0) setW(next); } if (typeof window !== 'undefined') setWin(window.innerWidth); };
    read();
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    window.addEventListener('resize', read);
    return () => { ro.disconnect(); window.removeEventListener('resize', read); };
  }, []);
  return [ref, w, win];
}
