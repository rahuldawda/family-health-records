import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { grouped, hasRangeLine, homeGroups, lineRowOf, newerSentence, reportNote, rowContext, valueInWords, type HomeRow, type Summary, type SummarySource } from '@fhr/core';
import { AboutBars } from '../look/AboutBars.tsx';
import { ResultRow } from '../look/ResultRow.tsx';
import { useRangeWords } from '../look/range-words.ts';
import { allUnverified } from './LaptopResults.tsx';
import { SeeLink } from './SeeLink.tsx';
import { useTextEnv } from './SummaryCard.tsx';

// between words in a heading
const SP = ' ';

/**
 * Home's results on a phone in the Standard look (STORY-133; components.md section 9): the three groups under each other, one row a result. A row opens the test's page, where its range and its results over time are.
 * What a row says to a screen reader is the card's own sentence (core).
 */
export function PhoneResults(p: { summary: Summary; none: string; onOpen?: ((code: string) => void) | undefined; hrefOf?: ((code: string) => string) | undefined; onSee?: ((source: SummarySource) => void) | undefined; focusCode: string | null }) {
  const { t } = useTranslation();
  const env = useTextEnv();
  const rangeWords = useRangeWords();
  const g = homeGroups(p.summary);
  const root = useRef<HTMLDivElement>(null);
  const outUnverified = allUnverified(g.out); const inUnverified = allUnverified(g.inRange);
  const { focusCode } = p;
  useEffect(() => { if (focusCode) root.current?.querySelector<HTMLElement>(`[data-testid="summary-card-${CSS.escape(focusCode)}"]`)?.focus(); }, [focusCode]);
  const row = (r: HomeRow, group: 'out' | 'in' | 'other') => {
    const c = r.card;
    const why = r.reason === 'unclear' ? t('look.notSure') : r.reason === 'printed_words' ? rangeWords(c) : t('look.noRange');
    const side = c.status === 'high' || c.status === 'low' ? c.status : null;
    const notes = [c.sourceDeleted ? t('status.sourceDeleted') : '', r.older ? t('look.older', { date: env.formatDate(r.date) }) : ''].filter(Boolean);
    // "Not sure, see the report" leads there itself, and so does a result without a chart; such a row has the way under it, not in it
    const unclear = group === 'other' && r.reason === 'unclear';
    const status = group === 'out' ? (side === 'high' ? t('status.high') : t('status.low')) : group === 'other' && !unclear ? why : '';
    const line = group === 'other' ? null : lineRowOfCard(r);
    // said once by the heading, where nobody has checked any row under it; a row without a bar has no hollow mark, so it keeps the word
    const said = ((group === 'out' && outUnverified) || (group === 'in' && inUnverified)) && hasRangeLine(line);
    const face = (
      <ResultRow
        small={group !== 'out'} name={r.shortName} value={grouped(c.valueText)} unit={c.unit} bar={line} range={group === 'other' ? '' : rangeWords(c)}
        status={status} side={group === 'out' ? side : null} unverified={c.unverified && !said ? t('status.unverified') : ''} hollow={c.unverified}
        notes={notes} paper={reportNote(c, env)} under={newerSentence(c, env)} said={c.signed ? valueInWords(c, env) : null} more={[said ? t('status.unverified') : '', group === 'in' ? t('status.inRange') : '', rowContext(c, r.shortName, env)].filter((x) => x !== '').join(', ')} ids={(part) => `summary-${part}-${c.code}`}
      />
    );
    const shared = { className: 'look-tap', 'data-testid': `summary-card-${c.code}` } as const;
    const see = unclear ? <SeeLink card={c} onSee={p.onSee} testId={`summary-see-${c.code}`} className="look-result-see" words={why} /> : c.noTrend && c.source ? <SeeLink card={c} onSee={p.onSee} testId={`summary-see-${c.code}`} className="look-result-see" words={t('trends.details.see')} /> : null;
    return <li key={c.code}>{p.onOpen && !c.noTrend ? <a {...shared} href={p.hrefOf?.(c.code) ?? '/trends'} onClick={(e) => { e.preventDefault(); p.onOpen!(c.code); }}>{face}</a> : <div {...shared} role="group">{face}</div>}{see}</li>;
  };
  return (
    <div ref={root} className="look-phone-results">
      <section aria-labelledby="summary-out-title" data-testid="summary-out">
        <h2 className={outUnverified ? 'look-heading look-heading--all' : 'look-heading'} id="summary-out-title" data-testid="summary-out-title">{t('summary.outTitle')}<AboutBars />{outUnverified ? <>{SP}<span className="look-note look-note--ink2" data-testid="summary-out-unverified">{t('look.allUnverified')}</span></> : null}</h2>
        {g.out.length === 0 ? <p className="look-none" data-testid="summary-out-none">{p.none}</p> : <ul>{g.out.map((r) => row(r, 'out'))}</ul>}
      </section>
      {g.inRange.length > 0 ? <section aria-labelledby="summary-latest-title" data-testid="summary-latest"><h2 className={inUnverified ? 'look-heading look-heading--all' : 'look-heading'} id="summary-latest-title" data-testid="summary-latest-title">{t('look.inRange')}{inUnverified ? <>{SP}<span className="look-note look-note--ink2" data-testid="summary-latest-unverified">{t('look.allUnverified')}</span></> : null}</h2><ul>{g.inRange.map((r) => row(r, 'in'))}</ul></section> : null}
      {g.other.length > 0 ? <section aria-labelledby="summary-other-title" data-testid="summary-other"><h2 className="look-heading" id="summary-other-title">{t('look.other')}</h2><ul>{g.other.map((r) => row(r, 'other'))}</ul></section> : null}
    </div>
  );
}

const lineRowOfCard = (r: HomeRow) => { const line = lineRowOf(r.card); return line ? { ...line, unverified: r.card.unverified, testId: `summary-rangeline-${r.card.code}` } : null; };
