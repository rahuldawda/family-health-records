import type { KeyboardEvent, RefObject } from 'react';

/** The keys of a list whose rows are chosen (role="option"): the arrows, Home and End go through every row inside `root`, in all its lists, and choose the one they reach. */
export function useRows(root: RefObject<HTMLElement | null>, choose: (id: string) => void): (e: KeyboardEvent<HTMLElement>) => void {
  return (e) => {
    const list = [...(root.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = list.indexOf(e.target as HTMLElement);
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1;
    if (at < 0 || !list[to]) return;
    e.preventDefault();
    list[to].focus();
    choose(list[to].dataset.code!);
  };
}
