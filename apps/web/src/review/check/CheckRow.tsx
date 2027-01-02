import { memo, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type Doubt, type HintAt, type ReviewValue, type RowForm } from '@fhr/core';
import { Icon } from '../../look/Icon.tsx';
import type { CheckLayout } from './layout.ts';
import { StripPicture } from './StripPicture.tsx';
import type { StripState } from './useStrips.ts';
import { doubtWords, shownRow } from './words.ts';

export interface RowActions {
  tick: (id: string, on: boolean) => void; fix: (id: string) => void; page: (id: string) => void; retry: () => void; undo: (id: string) => void;
  /** The row was fully on the screen, or had the focus, with its picture there. */
  seen: (id: string) => void;
}
export interface CheckRowProps {
  value: ReviewValue; group: 'closely' | 'newTests' | 'clear'; doubt?: Doubt;
  /** The same words as at a neighbour are said once, above the first of them; a screen reader still has them at every row. */
  doubtAt?: HintAt | null;
  /** The paper does not say here whether this is of blood or of urine: the person is asked, until the name says it. */
  askAt?: HintAt | null;
  /** The first row under a heading of the paper, which is then shown over it. */
  headed: boolean;
  /** The row after a run of rows that share a hint, without one of its own. */
  apart?: boolean;
  /** False: there is nothing to agree with until the form was filled in. */
  tick: boolean;
  /** It was fully on the screen: what opens the button of its group. */
  seen: boolean;
  form: RowForm | undefined; ticked: boolean; gone: boolean; locked: boolean;
  strip: StripState | undefined; width: number; layout: CheckLayout;
  /** The first row of a stacked group says what is what. */
  labels: boolean;
  /** How much of the window's foot the bars cover. */
  foot: number;
  act: RowActions;
}

/** Tells once when the whole row was on the screen above the save bar; for a row taller than the window, when both its ends were. It looks again when the picture comes.
 * The first and the last part of the row are watched as well: while a tall row goes by from its top to its bottom, the share of it that is on the screen does not change, and the browser says nothing. */
function useSeen(id: string, ready: boolean, foot: number, seen: (id: string) => void) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || typeof IntersectionObserver === 'undefined') return;
    let top = false; let bottom = false;
    const watch = new IntersectionObserver((list) => {
      for (const e of list) {
        const window_ = e.rootBounds;
        if (!e.isIntersecting || !window_) continue;
        if (e.target !== el.lastElementChild && e.boundingClientRect.top >= window_.top - 1) top = true;
        if (e.target !== el.firstElementChild && e.boundingClientRect.bottom <= window_.bottom + 1) bottom = true;
        const tall = el.getBoundingClientRect().height > window_.height;
        if ((e.target === el && e.intersectionRatio >= 0.98) || (tall && top && bottom)) { watch.disconnect(); seen(id); return; }
      }
    }, { rootMargin: `0px 0px ${-foot}px 0px`, threshold: [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98, 1] });
    for (const part of new Set([el, el.firstElementChild, el.lastElementChild])) if (part) watch.observe(part);
    return () => watch.disconnect();
  }, [id, ready, foot, seen]);
  return ref;
}

/** One row: what to check (only when in doubt), the paper, what the app read, "Same" and "Fix". It says nothing of its own about the result. */
export const CheckRow = memo(function CheckRow(p: CheckRowProps) {
  const { t } = useTranslation();
  const { value: v, act } = p;
  const id = v.id;
  const ready = p.strip !== undefined && p.strip !== 'failed';
  const ref = useSeen(id, ready, p.foot, act.seen);
  const s = shownRow(t, v, p.form);
  const off = p.form?.kind === 'notResult';
  const changed = p.form !== undefined && !off && p.form.kind !== 'same';
  const keep = p.group === 'newTests' && !changed;
  const ask = Boolean(p.askAt) && !off;
  const reading = [s.value, s.unit].filter(Boolean).join(' ');
  const can = p.tick || changed;
  const tickWord = keep ? t('checkAll.keepName') : t('checkAll.same');
  // the sample is added to the name on the form, which "Choose test" would not say
  const fixWord = keep && !ask ? t('checkAll.chooseTest') : t('checkAll.fix');
  const label = (word: string): ReactNode => (p.labels && !p.layout.columns ? <p className="check-label">{word}</p> : null);
  const sign = p.layout.calm ? <span aria-hidden="true">{t('common.iconInfo')}</span> : <Icon name="circle-alert" />;
  const hint = (kind: 'doubt' | 'sample', at: HintAt | null | undefined, words: string): ReactNode => (
    <p className={at === 'again' ? 'visually-hidden' : 'check-doubt'} id={`check-${kind}-${id}`} data-testid={`check-${kind}-${id}`}>{at === 'again' ? null : sign}<span>{words}</span></p>
  );
  const about = [p.doubt ? `check-doubt-${id}` : '', ask ? `check-sample-${id}` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <li ref={ref} className={['check-item', p.ticked ? 'check-item--on' : '', p.apart ? 'check-item--apart' : ''].filter(Boolean).join(' ')} data-testid={`check-row-${id}`} data-seen={p.seen} onFocus={() => { if (ready) act.seen(id); }}>
      {p.doubt ? hint('doubt', p.doubtAt, doubtWords(t, p.doubt, v, p.doubtAt === 'first')) : null}
      {ask ? hint('sample', p.askAt, t('checkAll.askSample')) : null}
      <div className="check-paper">
        {label(t('checkAll.onPaper'))}
        <StripPicture id={id} state={p.strip} alt={t('review.crop.alt', { text: v.rawText })} width={p.width} rem={p.layout.rem} calm={p.layout.calm} stacked={!p.layout.columns} headed={p.headed} onOpen={act.page} onRetry={act.retry} />
      </div>
      <div className="check-read" lang="en">
        {label(t('checkAll.appRead'))}
        {off ? null : (
          <>
            <p className="check-name" data-testid={`check-name-${id}`}>{s.name}</p>
            <p className="check-line"><span className="check-value" data-testid={`check-value-${id}`}><b className="check-number">{s.value}</b>{s.unit ? <b className="check-unit">{` ${s.unit}`}</b> : null}</span>{s.range ? <span className="check-range" data-testid={`check-range-${id}`}>{s.range}</span> : null}</p>
            {s.mark ? <p className="check-mark" data-testid={`check-mark-${id}`}>{t('checkAll.paperMarks', { word: s.mark === 'high' ? t('status.high') : t('status.low') })}</p> : null}
            {changed ? <p className="check-mark" data-testid={`check-changed-${id}`}>{t('checkAll.youChanged')}</p> : null}
          </>
        )}
      </div>
      {p.gone ? <p className="check-answer" role="status" data-testid={`check-gone-${id}`}>{t('checkAll.gone')}</p> : off ? (
        <p className="check-answer check-answer--off" data-testid={`check-off-${id}`}><span>{t('checkAll.marked')}</span> <button type="button" className="btn btn-text check-btn" data-testid={`check-undo-${id}`} aria-disabled={p.locked || undefined} onClick={() => act.undo(id)}>{t('common.undo')}</button></p>
      ) : (
        <div className="check-answer">
          {can ? (
            <label className={p.ticked ? 'check-tick check-tick--on' : 'check-tick'}>
              <input type="checkbox" autoComplete="off" data-testid={`check-tick-${id}`} checked={p.ticked} aria-disabled={p.locked || undefined} aria-label={[tickWord, s.name, reading].join(', ')} aria-describedby={about} onChange={(e) => act.tick(id, e.target.checked)} />
              <span aria-hidden="true">{tickWord}</span>
            </label>
          ) : null}
          <button type="button" className="btn btn-outlined check-btn" data-testid={`check-fix-${id}`} aria-disabled={p.locked || undefined} aria-label={[fixWord, s.name].join(', ')} aria-describedby={p.tick || changed ? undefined : about} onClick={() => { if (!p.locked) act.fix(id); }}>{fixWord}</button>
        </div>
      )}
    </li>
  );
});
