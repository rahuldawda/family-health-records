/** Widths of the grey lines, so that they look like names of different length. */
const NAMES = [7, 9.4, 7.5, 8.8, 4, 8.1, 7.9, 3, 8.8];
/** What stands where the results will be while they are read (STORY-133; components.md section 3): still grey lines and an empty surface. Nothing moves, and a screen reader hears only the words above it. */
export function LoadingRows({ list = false }: { /** A page that is a list only: no surface beside it. */ list?: boolean } = {}) {
  return (
    <div className={list ? 'look-loading' : 'look-split look-loading'} aria-hidden="true" data-testid="look-loading">
      <div>{NAMES.map((w, i) => <svg key={i} className="look-loading__row" height="44" width="100%"><rect y="16" width={`${w}rem`} height="12" rx="3" /><rect x="62%" y="16" width="4rem" height="12" rx="3" /><rect x="76%" y="20" width="24%" height="4" rx="2" /></svg>)}</div>
      {list ? null : <div className="look-surface" />}
    </div>
  );
}
