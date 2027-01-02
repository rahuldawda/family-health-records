// STORY-127: how the page that checks a report is laid out: three columns, or stacked; the compact sizes of a laptop, or today's; and how many rows one button ticks.
import { useEffect, useLayoutEffect, useState } from 'react';

export interface CheckLayout {
  /** Paper, reading and answer side by side: from 960 px, later when the text is enlarged. */
  columns: boolean;
  /** Text of about 14 px and controls of 32 px (the owner's wish for a laptop); never in Calm, nor on a phone held sideways. */
  compact: boolean;
  /** Rows in a group: 8, on a phone 5, in Calm or with large text 3. */
  group: number;
  /** One rem in pixels. */
  rem: number;
  /** Whether the letters of the paper are drawn for Calm. */
  calm: boolean;
}
const LARGE_TEXT = 24;
export function layoutOf(w: number, h: number, rem: number, coarse: boolean, calm: boolean): CheckLayout {
  const columns = !calm && w / rem >= 60;
  return { columns, compact: !calm && w / rem >= 48 && !(coarse && h / rem <= 30), group: calm || rem >= LARGE_TEXT ? 3 : columns ? 8 : 5, rem, calm };
}
/** The classes of the element around the page. */
export const checkClass = (l: CheckLayout): string => ['page', 'check', l.columns ? 'check--columns' : 'check--stacked', l.compact ? 'check--compact' : '', l.calm ? 'check--calm' : ''].filter(Boolean).join(' ');
const read = (calm: boolean): CheckLayout => {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return layoutOf(window.innerWidth, window.innerHeight, rem, typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, calm);
};
const same = (a: CheckLayout, b: CheckLayout): boolean => (Object.keys(a) as (keyof CheckLayout)[]).every((k) => a[k] === b[k]);
export function useCheckLayout(calm: boolean): CheckLayout {
  const [layout, setLayout] = useState<CheckLayout>(() => (typeof window === 'undefined' ? layoutOf(360, 640, 16, true, calm) : read(calm)));
  useEffect(() => {
    const on = () => setLayout((was) => { const now = read(calm); return same(was, now) ? was : now; });
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [calm]);
  return layout;
}

/** The space the app's own bar takes at the bottom of the window (a phone's tabs), and whether the save bar may stay there: not when it would cover more than a fifth of the window. `bar`: its height, 0 when it does not stay. The bar comes with the values, after the page itself: it is measured when it comes. */
export function useSaveBar(words: string): [(el: HTMLElement | null) => void, { stays: boolean; above: number; bar: number }] {
  const [el, ref] = useState<HTMLElement | null>(null);
  const [at, setAt] = useState({ stays: true, above: 0, bar: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const nav = document.querySelector('.appnav, .calm-tabs')?.getBoundingClientRect();
      const above = nav && nav.top > window.innerHeight / 2 ? Math.round(window.innerHeight - nav.top) : 0;
      const height = Math.round(el.getBoundingClientRect().height);
      const stays = height <= window.innerHeight / 5;
      const bar = stays ? height + above : above;
      setAt((was) => (was.stays === stays && was.above === above && was.bar === bar ? was : { stays, above, bar }));
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    window.addEventListener('resize', measure);
    return () => { watch?.disconnect(); window.removeEventListener('resize', measure); };
  }, [el, words]);
  return [ref, at];
}
