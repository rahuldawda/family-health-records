// S5-B8 (STORY-028 AC-1 to AC-3, edge "card accessible name"): the words of a summary card. Pure. Every sentence comes from the catalogue (summary.*, status.*) through the
// `t` the caller passes (the app's own), so a translation can reorder the words; with no `t` the English catalogue is used (tests). No interpretation word exists here:
// the only change words are "Up", "Down", "Same as on" and "First result".
import status from '../../../i18n/locales/en/status.json' with { type: 'json' };
import summary from '../../../i18n/locales/en/summary.json' with { type: 'json' };
import words from './summary-unit-words.json' with { type: 'json' };
import type { SummaryCard } from './summary.ts';

export type Translate = (key: string, vars?: Record<string, string | number>) => string;
export interface TextEnv { t: Translate; formatDate: (isoDate: string) => string }

const catalogue = { ...summary, ...status } as unknown as Record<string, unknown>;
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

/** "Report range 150 to 199 mg/dL", "Report range under 200 mg/dL", "Report range above 40 mg/dL", with ", converted from the printed ..." when the value was converted. Null when no range is printed. */
export function rangeLine(card: Pick<SummaryCard, 'low' | 'high' | 'unit' | 'printedRange'>, env: TextEnv = englishEnv): string | null {
  const { t } = env;
  const line = (low: number | null, high: number | null, unit: string, printed: boolean): string | null => {
    if (low !== null && high !== null) return printed ? t('summary.printedRange', { low: num(low), high: num(high), unit }) : t('summary.reportRange', { low: num(low), high: num(high), unit });
    if (high !== null) return printed ? t('summary.printedUnder', { high: num(high), unit }) : t('summary.reportRangeUnder', { high: num(high), unit });
    if (low !== null) return printed ? t('summary.printedAbove', { low: num(low), unit }) : t('summary.reportRangeAbove', { low: num(low), unit });
    return null;
  };
  const shown = line(card.low, card.high, card.unit, false);
  const printed = card.printedRange ? line(card.printedRange.low, card.printedRange.high, card.printedRange.unit, true) : null;
  if (shown && printed) return t('summary.rangeConverted', { range: shown, printed });
  return shown;
}

const statusWord = (s: SummaryCard['status'], t: Translate): string => (s === 'high' ? t('status.high') : s === 'low' ? t('status.low') : s === 'in_range' ? t('status.inRange') : t('status.noRange'));

/** The one accessible name of a card: "<test> <value> <unit in words>, <status word>, report range <low> to <high>, <date>, <change sentence>", plus ", unverified" and ", source deleted". */
export function cardLabel(card: SummaryCard, env: TextEnv = englishEnv): string {
  const { t } = env;
  const parts: string[] = [`${card.name} ${card.valueText} ${unitInWords(card.unit)}`, statusWord(card.status, t)];
  if (card.low !== null && card.high !== null) parts.push(t('summary.labelRange', { low: num(card.low), high: num(card.high) }));
  else if (card.high !== null) parts.push(t('summary.labelUnder', { high: num(card.high) }));
  else if (card.low !== null) parts.push(t('summary.labelAbove', { low: num(card.low) }));
  parts.push(env.formatDate(card.date));
  const change = changeSentence(card, env);
  if (change) parts.push(change);
  if (card.unverified) parts.push(t('summary.labelUnverified'));
  if (card.sourceDeleted) parts.push(t('summary.labelSourceDeleted'));
  return parts.join(', ');
}
