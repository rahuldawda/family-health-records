// S5-B8 (STORY-028 AC-1 to AC-3, edge "card accessible name"): the words of a summary card. Pure. Every sentence comes from the catalogue (summary.*, status.*) through the
// `t` the caller passes (the app's own), so a translation can reorder the words; with no `t` the English catalogue is used (tests). No interpretation word exists here:
// the only change words are "Up", "Down", "Same as on" and "First result".
import { cardLimit } from './home-groups.ts';
import status from '../../../i18n/locales/en/status.json' with { type: 'json' };
import summary from '../../../i18n/locales/en/summary.json' with { type: 'json' };
import trends from '../../../i18n/locales/en/trends.json' with { type: 'json' };
import { ungrouped } from '../extraction/parse.ts';
import { spokenSigned, type PointWords } from './point-text.ts';
import { unreadWords, type UnreadRange } from './printed-status.ts';
import words from './summary-unit-words.json' with { type: 'json' };
import type { SummaryCard } from './summary.ts';

export type Translate = (key: string, vars?: Record<string, string | number>) => string;
export interface TextEnv { t: Translate; formatDate: (isoDate: string) => string }

const catalogue = { ...summary, ...status, ...trends } as unknown as Record<string, unknown>;
const lookup = (key: string): string | undefined => {
  let cur: unknown = catalogue;
  for (const part of key.split('.')) cur = typeof cur === 'object' && cur !== null ? (cur as Record<string, unknown>)[part] : undefined;
  return typeof cur === 'string' ? cur : undefined;
};
/** English catalogue lookup with {{vars}} and the _one / _other plural keys. */
const englishT: Translate = (key, vars = {}) => {
  const plural = typeof vars.count === 'number' ? (vars.count === 1 ? lookup(`${key}_one`) : lookup(`${key}_other`)) : undefined;
  const text = plural ?? lookup(key) ?? key;
  return text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ''));
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "14 Jun 2026" from 'YYYY-MM-DD' (the app passes @fhr/i18n's formatDate). */
const englishDate = (iso: string): string => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}` : iso; };
export const englishEnv: TextEnv = { t: englishT, formatDate: englishDate };

/** "mg/dL" -> "milligrams per decilitre". A unit that is not listed is returned as written. */
export function unitInWords(unit: string): string {
  const parts = unit.split('/');
  if (parts.length !== 2) return (words.numerator as Record<string, string>)[unit] ?? unit;
  const top = parts[0]!.trim();
  const num = top === '' ? '' : (words.numerator as Record<string, string>)[top];
  const den = (words.denominator as Record<string, string>)[parts[1]!.trim()];
  return num !== undefined && den ? `${num} ${words.per} ${den}`.trim() : unit;
}

const num = (n: number): string => String(n);

/** "Up 12 mg/dL since 14 Jun 2026", "Down 15 mg/dL since 14 Jun 2026", "Same as on 14 Jun 2026", "First result"; null when the card has no change line. */
export function changeSentence(card: Pick<SummaryCard, 'change'>, env: TextEnv = englishEnv): string | null {
  const c = card.change;
  if (!c) return null;
  if (c.kind === 'first') return env.t('summary.firstResult');
  if (c.kind === 'same') return env.t('summary.changeSame', { date: env.formatDate(c.since) });
  return c.kind === 'up'
    ? env.t('summary.changeUp', { amount: c.amount, unit: c.unit, date: env.formatDate(c.since) })
    : env.t('summary.changeDown', { amount: c.amount, unit: c.unit, date: env.formatDate(c.since) });
}

const unreadLine = (u: UnreadRange, t: Translate): string => t('trends.details.range', { range: unreadWords(u, t('trends.words.asPrinted')) });
/** What the newer-result sentence says where its status goes: the status word, or the printed words of a range that decides nothing. */
const newerStatus = (n: NonNullable<SummaryCard['newer']>, t: Translate): string => (n.unread ? unreadLine(n.unread, t) : statusWord(n.status, t));

/** "Report range 150 to 199 mg/dL", "Report range under 200 mg/dL", "Report range above 40 mg/dL", with ", converted from the printed ..." when the value was converted. Null when no range is printed. */
export function rangeLine(card: Pick<SummaryCard, 'low' | 'high' | 'unit' | 'printedRange' | 'rangeText' | 'unread' | 'refText'>, env: TextEnv = englishEnv): string | null {
  const { t } = env;
  if (card.unread) return unreadLine(card.unread, t);
  // range words with no stored bound (a signed result only): as printed
  if (card.rangeText) return t('trends.details.range', { range: card.rangeText });
  const limit = cardLimit(card.low === null && card.high === null && card.printedRange ? { ...card, low: card.printedRange.low, high: card.printedRange.high } : card);
  const line = (low: number | null, high: number | null, unit: string, printed: boolean): string | null => {
    if (low !== null && high !== null) return printed ? t('summary.printedRange', { low: num(low), high: num(high), unit }) : t('summary.reportRange', { low: num(low), high: num(high), unit });
    if (high !== null && limit === 'upTo') return printed ? t('summary.printedUpTo', { high: num(high), unit }) : t('summary.reportRangeUpTo', { high: num(high), unit });
    if (high !== null) return printed ? t('summary.printedUnder', { high: num(high), unit }) : t('summary.reportRangeUnder', { high: num(high), unit });
    if (low !== null && limit === 'orOver') return printed ? t('summary.printedOrOver', { low: num(low), unit }) : t('summary.reportRangeOrOver', { low: num(low), unit });
    if (low !== null) return printed ? t('summary.printedAbove', { low: num(low), unit }) : t('summary.reportRangeAbove', { low: num(low), unit });
    return null;
  };
  const shown = line(card.low, card.high, card.unit, false);
  const printed = card.printedRange ? line(card.printedRange.low, card.printedRange.high, card.printedRange.unit, true) : null;
  if (shown && printed) return t('summary.rangeConverted', { range: shown, printed });
  return shown;
}

const statusWord = (s: SummaryCard['status'], t: Translate): string =>
  (s === 'high' ? t('status.high') : s === 'low' ? t('status.low') : s === 'in_range' ? t('status.inRange') : s === 'unclear' ? t('status.unclear') : t('status.noRange'));

type SignWords = Pick<PointWords, 'under' | 'over' | 'orUnder' | 'orOver'>;
const signWords = (t: Translate): SignWords => ({
  under: t('trends.words.under'), over: t('trends.words.over'),
  orUnder: (value) => t('trends.words.orUnder', { value }), orOver: (value) => t('trends.words.orOver', { value }),
});
/** A card's value for a screen reader: a sign is said in words. */
const spokenValue = (v: { valueText: string; unit: string; signed?: true }, t: Translate): string =>
  (v.signed ? spokenSigned(v.valueText, signWords(t), unitInWords(v.unit)) : `${v.valueText} ${unitInWords(v.unit)}`);

/** The one accessible name of a card: "<test> <value> <unit in words>, <status word>, report range <low> to <high>, <date>, <change sentence>", plus ", unverified" and ", source deleted". */
export function newerSentence(card: Pick<SummaryCard, 'newer'>, env: TextEnv = englishEnv): string | null {
  const n = card.newer;
  if (!n) return null;
  return env.t('summary.newerResult', { result: [n.valueText, n.unit].filter((x) => x !== '').join(' '), date: env.formatDate(n.date), status: newerStatus(n, env.t) });
}

/** The newer-result sentence for a screen reader, when its value holds a sign. */
export function newerSpoken(card: Pick<SummaryCard, 'newer'>, env: TextEnv = englishEnv): string | null {
  const n = card.newer;
  if (!n?.signed) return null;
  return env.t('summary.newerResult', { result: spokenValue(n, env.t), date: env.formatDate(n.date), status: newerStatus(n, env.t) });
}

export function cardLabel(card: SummaryCard, env: TextEnv = englishEnv): string {
  const { t } = env;
  return [`${card.name} ${spokenValue(card, t)}`, ...(card.unread ? [] : [statusWord(card.status, t)]), ...context(card, env, true)].join(', ');
}

/** The value of a card in words: "under 50 milligrams per decilitre". */
export const valueInWords = (card: SummaryCard, env: TextEnv = englishEnv): string => spokenValue(card, env.t);

/** True when the number shown is not the one on the paper. Another spelling of the same unit ("gm%" for "g/dL", "/cumm" for "/uL") keeps the digits: that is no other number. */
const otherNumber = (card: Pick<SummaryCard, 'valueText' | 'reportedText'>): boolean =>
  card.reportedText !== null && Number(ungrouped(card.reportedText.trim())) !== Number(ungrouped(card.valueText.trim()));

/** "Report: 5.8 mmol/L": what the paper says, where Home shows another number (clinical review, 2 January 2027). Null where the number is the paper's. `spoken`: the unit in words; `cardLabel` and `rowContext` say it already. */
export function reportNote(card: Pick<SummaryCard, 'valueText' | 'reportedText' | 'reportedUnit'>, env: TextEnv = englishEnv, spoken = false): string | null {
  if (!otherNumber(card)) return null;
  const unit = card.reportedUnit ?? '';
  return env.t('summary.reportNumber', { value: card.reportedText!, unit: spoken ? unitInWords(unit) : unit }).trim();
}

/** What a listener still needs after the words that stand in a row (its name, value, unit and status; WCAG 2.5.3 wants those first): the full name where the row has a short one, the unit in words, the report's range, the date and the change (STORY-133). */
export function rowContext(card: SummaryCard, shownName: string, env: TextEnv = englishEnv): string {
  return [shownName === card.name ? '' : card.name, unitInWords(card.unit), ...context(card, env, false)].filter((x) => x !== '').join(', ');
}

function context(card: SummaryCard, env: TextEnv, marks: boolean): string[] {
  const { t } = env;
  const limit = cardLimit(card);
  const parts: string[] = [];
  const paper = reportNote(card, env, true);
  if (paper !== null) parts.push(paper);
  if (card.low !== null && card.high !== null) parts.push(t('summary.labelRange', { low: num(card.low), high: num(card.high) }));
  else if (card.high !== null) parts.push(limit === 'upTo' ? t('summary.labelUpTo', { high: num(card.high) }) : t('summary.labelUnder', { high: num(card.high) }));
  else if (card.low !== null) parts.push(limit === 'orOver' ? t('summary.labelOrOver', { low: num(card.low) }) : t('summary.labelAbove', { low: num(card.low) }));
  else if (card.rangeText) parts.push(`${t('trends.words.reportRange')} ${card.rangeText}`);
  else if (card.unread) parts.push(`${t('trends.words.reportRange')} ${unreadWords(card.unread, t('trends.words.asPrinted'))}`);
  parts.push(env.formatDate(card.date));
  const change = changeSentence(card, env);
  if (change) parts.push(change);
  if (card.unverified && marks) parts.push(t('summary.labelUnverified'));
  if (card.sourceDeleted && marks) parts.push(t('summary.labelSourceDeleted'));
  // the newer result comes last: "unverified" and "source deleted" are about the value shown
  if (card.newer) parts.push(t('summary.labelNewer', { result: spokenValue(card.newer, t), date: env.formatDate(card.newer.date), status: newerStatus(card.newer, t) }));
  return parts;
}
