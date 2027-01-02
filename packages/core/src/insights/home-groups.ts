// STORY-133 (docs/design/look/components.md section 5): the results of Home in three groups, the same for both apps. Pure; words are the caller's (a reason is a code), nothing is logged.
import shortNames from './home-short-names.json' with { type: 'json' };
import { limitWord, type LimitWord } from './status.ts';
import type { Summary, SummaryCard } from './summary.ts';

/** Why a result has no High, Low or In range: the report printed no range; what it printed does not decide; or it printed words, which `card.unread` holds. */
export type NoStatusReason = 'no_range' | 'unclear' | 'printed_words';
export interface HomeRow {
  card: SummaryCard;
  /** For Home only. The test's page, Calm, print and a screen reader say `card.name`. */
  shortName: string;
  /** 'YYYY-MM-DD', as in the card. */
  date: string;
  /** Not from the latest report: the row says its own date. */
  older: boolean;
  /** Set in `other` only. */
  reason: NoStatusReason | null;
}
export interface HomeGroups {
  /** The date of the newest result on Home; null with no result. A report whose values all wait for a check is not counted: Home shows nothing of it. */
  latest: string | null;
  out: HomeRow[];
  inRange: HomeRow[];
  /** "No range or not sure". */
  other: HomeRow[];
}

const SHORT: Readonly<Record<string, string>> = shortNames.names;
/** The test's name on Home. A test that is not in the list keeps its full name. */
export const homeName = (card: Pick<SummaryCard, 'code' | 'name'>): string => SHORT[card.code] ?? card.name;

const reasonOf = (c: SummaryCard): NoStatusReason => (c.unread ? 'printed_words' : c.status === 'unclear' ? 'unclear' : 'no_range');

/**
 * Every result of the summary in exactly one group. The latest report comes first, then the older ones; inside a report by page and then in the dictionary's order. Nothing is ranked by how far out it is.
 */
export function homeGroups(summary: Pick<Summary, 'all' | 'outAll' | 'latestAll'>): HomeGroups {
  const cards = summary.all ?? [...summary.outAll, ...summary.latestAll];
  const latest = cards.reduce<string | null>((d, c) => (d === null || c.date > d ? c.date : d), null);
  const g: HomeGroups = { latest, out: [], inRange: [], other: [] };
  for (const card of cards) {
    const judged = card.status === 'high' || card.status === 'low' ? g.out : card.status === 'in_range' && !card.unread ? g.inRange : null;
    (judged ?? g.other).push({ card, shortName: homeName(card), date: card.date, older: card.date !== latest, reason: judged ? null : reasonOf(card) });
  }
  return g;
}

/** A card's range in parts, for "12 to 15", "under 200", "up to 200", "over 40" and "40 or over"; the numbers are grouped for reading. `words`: what the report printed, where it is no range the app can place. */
export type RangeParts = { kind: 'between'; low: string; high: string } | { kind: 'under' | 'upTo'; high: string } | { kind: 'over' | 'orOver'; low: string } | { kind: 'words'; text: string } | null;
/** The word of a card's one limit, from what its report printed (in the printed unit); null with two limits or none. */
export const cardLimit = (card: Pick<SummaryCard, 'low' | 'high' | 'refText'> & Partial<Pick<SummaryCard, 'unit' | 'printedRange'>>): LimitWord | null =>
  limitWord({ refLow: card.low, refHigh: card.high, refText: card.refText ?? null, unit: card.printedRange?.unit ?? card.unit ?? null });
export function rangeParts(card: Pick<SummaryCard, 'low' | 'high' | 'rangeText' | 'unread' | 'refText'> & Partial<Pick<SummaryCard, 'unit' | 'printedRange'>>): RangeParts {
  if (card.unread) return { kind: 'words', text: card.unread.words };
  const { low, high } = card;
  if (low !== null && high !== null) return { kind: 'between', low: grouped(String(low)), high: grouped(String(high)) };
  if (high !== null) return { kind: cardLimit(card) === 'under' ? 'under' : 'upTo', high: grouped(String(high)) };
  if (low !== null) return { kind: cardLimit(card) === 'over' ? 'over' : 'orOver', low: grouped(String(low)) };
  return card.rangeText ? { kind: 'words', text: card.rangeText } : null;
}

/** The digits in pairs from the right: "12345" as "1,23,45". */
function inPairs(digits: string): string {
  let out = digits.slice(-2);
  for (let i = digits.length - 2; i > 0; i -= 2) out = `${digits.slice(Math.max(0, i - 2), i)},${out}`;
  return out;
}

/** "245000" as "2,45,000", to be read; a text that is not a plain number (a sign, words, commas already) stays as it is. Never for a number that is computed with or stored. */
export function grouped(text: string): string {
  const m = /^(-?)(\d{4,})(\.\d+)?$/.exec(text.trim());
  if (!m) return text;
  const int = m[2]!;
  return `${m[1]}${inPairs(int.slice(0, -3))},${int.slice(-3)}${m[3] ?? ''}`;
}
