import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, homeGroups, lineRowOf, rowContext, valueInWords, type HomeRow, type Summary } from '@fhr/core';
import { AboutBars } from '../look/AboutBars.tsx';
import { ResultRow } from '../look/ResultRow.tsx';
import { useRangeWords } from '../look/range-words.ts';
import { useTextEnv } from './SummaryCard.tsx';

/**
 * Home's results on a phone in the Standard look (STORY-133; components.md section 9): the three groups under each other, one row a result. A row opens the test's page, where its range and its results over time are.
 * What a row says to a screen reader is the card's own sentence (core).
 */
export function PhoneResults(p: { summary: Summary; none: string; onOpen?: ((code: string) => void) | undefined; hrefOf?: ((code: string) => string) | undefined; focusCode: string | null }) {
  const { t } = useTranslation();
  const env = useTextEnv();
  const rangeWords = useRangeWords();
  const g = homeGroups(p.summary);
  const root = useRef<HTMLDivElement>(null);
  const { focusCode } = p;
  useEffect(() => { if (focusCode) root.current?.querySelector<HTMLElement>(`[data-testid="summary-card-${CSS.escape(focusCode)}"]`)?.focus(); }, [focusCode]);
  const row = (r: HomeRow, group: 'out' | 'in' | 'other') => {
    const c = r.card;
    const why = r.reason === 'unclear' ? t('look.notSure') : r.reason === 'printed_words' ? rangeWords(c) : t('look.noRange');
    const side = c.status === 'high' || c.status === 'low' ? c.status : null;
    const notes = [r.older ? t('look.older', { date: env.formatDate(r.date) }) : '', c.sourceDeleted ? t('status.sourceDeleted') : ''].filter(Boolean);
    const status = group === 'out' ? (side === 'high' ? t('status.high') : t('status.low')) : group === 'other' ? why : '';
    const face = (
      <ResultRow
        small={group !== 'out'} name={r.shortName} value={grouped(c.valueText)} unit={c.unit} bar={group === 'other' ? null : lineRowOfCard(r)} range={group === 'other' ? '' : rangeWords(c)}
        status={status} side={group === 'out' ? side : null} unverified={c.unverified ? t('status.unverified') : ''}
        notes={notes} said={c.signed ? valueInWords(c, env) : null} more={[group === 'in' ? t('status.inRange') : '', rowContext(c, r.shortName, env)].filter((x) => x !== '').join(', ')} ids={(part) => `summary-${part}-${c.code}`}
      />
    );
    const shared = { className: 'look-tap', 'data-testid': `summary-card-${c.code}` } as const;
    return <li key={c.code}>{p.onOpen && !c.noTrend ? <a {...shared} href={p.hrefOf?.(c.code) ?? '/trends'} onClick={(e) => { e.preventDefault(); p.onOpen!(c.code); }}>{face}</a> : <div {...shared} role="group">{face}</div>}</li>;
  };
  return (
    <div ref={root} className="look-phone-results">
      <section aria-labelledby="summary-out-title" data-testid="summary-out">
        <h2 className="look-heading" id="summary-out-title" data-testid="summary-out-title">{t('summary.outTitle')}<AboutBars /></h2>
        {g.out.length === 0 ? <p className="look-none" data-testid="summary-out-none">{p.none}</p> : <ul>{g.out.map((r) => row(r, 'out'))}</ul>}
      </section>
      {g.inRange.length > 0 ? <section aria-labelledby="summary-latest-title" data-testid="summary-latest"><h2 className="look-heading" id="summary-latest-title" data-testid="summary-latest-title">{t('look.inRange')}</h2><ul>{g.inRange.map((r) => row(r, 'in'))}</ul></section> : null}
      {g.other.length > 0 ? <section aria-labelledby="summary-other-title" data-testid="summary-other"><h2 className="look-heading" id="summary-other-title">{t('look.other')}</h2><ul>{g.other.map((r) => row(r, 'other'))}</ul></section> : null}
    </div>
  );
}

const lineRowOfCard = (r: HomeRow) => { const line = lineRowOf(r.card); return line ? { ...line, unverified: r.card.unverified, testId: `summary-rangeline-${r.card.code}` } : null; };
