import { useLayoutEffect, type RefObject } from 'react';

/** Card rows whenever the table does not fit its box: below 48rem, and above that when the columns (words are never split) are wider than the box at the person's text size. Measured as a table each time; layout only. */
export function useTableFit(ref: RefObject<HTMLElement | null>, shown: boolean): void {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!shown || !box) return;
    const fit = () => {
      box.classList.remove('trend-table-wrap--cards');
      const narrow = window.matchMedia?.('(max-width: 47.99rem)').matches === true;
      box.classList.toggle('trend-table-wrap--cards', narrow || box.scrollWidth > box.clientWidth);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  });
}
