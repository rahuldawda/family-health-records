import type { ReactNode } from 'react';

export interface RadioRow { id: string; testId: string; checked: boolean; children: ReactNode }

/** A radio group of rows (role="radio" on a div, so a row's words are the accessible name). Arrow keys move focus and the choice together, round the group (WAI-ARIA radio group); Space and Enter choose.
 * `arrowsOnlyFocus`: for a group whose choice acts at once (the role sheet): arrows only move focus, and nothing is chosen until Space, Enter or a press. */
export function RadioRows({ label, rows, onPick, arrowsOnlyFocus }: { label: string; rows: RadioRow[]; onPick: (id: string) => void; arrowsOnlyFocus?: boolean }) {
  // focus goes with the choice: left on the old row, the next arrow key would count from there again and never get past the second choice
  const move = (from: HTMLElement, i: number, d: number) => {
    const to = (i + d + rows.length) % rows.length;
    const r = rows[to];
    if (!r) return;
    const nodes = from.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    nodes?.[to]?.focus();
    if (!arrowsOnlyFocus) { onPick(r.id); return; }
    // the group's one Tab stop goes with focus: left on the checked row, Tab would stop inside the group a second time
    nodes?.forEach((n, j) => { n.tabIndex = j === to ? 0 : -1; });
  };
  return (
    <div role="radiogroup" aria-label={label} className="radio-rows">
      {rows.map((r, i) => (
        <div
          key={r.id} role="radio" aria-checked={r.checked} tabIndex={r.checked || (i === 0 && !rows.some((x) => x.checked)) ? 0 : -1} data-testid={r.testId}
          className={r.checked ? 'radio-row radio-row-on' : 'radio-row'} onClick={() => onPick(r.id)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); move(e.currentTarget, i, 1); }
            else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); move(e.currentTarget, i, -1); }
            else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onPick(r.id); }
          }}
        >
          <span className="radio-dot" aria-hidden="true" />
          <span className="radio-text">{r.children}</span>
        </div>
      ))}
    </div>
  );
}
