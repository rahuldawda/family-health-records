// STORY-120 (NAVIGATION rule 11): nothing on Home moves under a finger. What the results wait for before they are drawn, and what may stay drawn while a press lasts.
import type { SummaryView } from './summary-state.ts';

export interface HomeResultsInput {
  /** The person choice: undefined with no choice at all. */
  people?: 'loading' | 'ready' | 'error';
  /** The Home person, once known. */
  personId: string | null;
  /** The summary, or null when Home has none. */
  summary: { personId: string | null; view: { kind: SummaryView['kind'] } } | null;
  /** Whether "Values to check" is part of this Home, and the person whose count has answered or failed. */
  hasCard: boolean;
  countsFor: string | null;
  /** "Who may add" has answered or failed; true where "Add a report" floats and waits for nothing. */
  addAnswered: boolean;
  /** Anything else the look waits for (Calm: the person's role). */
  otherAnswered?: boolean;
}

/** True when the summary, the count and "who may add" have each answered or failed: the results are then drawn together. People that could not be loaded leave nothing to wait for. */
export function homeResultsReady(i: HomeResultsInput): boolean {
  if (!i.addAnswered || i.otherAnswered === false) return false;
  if (i.people === 'error' || (i.people === 'ready' && i.personId === null)) return true;
  if (i.people === 'loading') return false;
  if (i.summary && (i.summary.personId === null || i.summary.view.kind === 'loading')) return false;
  return !i.hasCard || (i.personId !== null && i.countsFor === i.personId);
}

type Drawn = { personId: string | null; view: { kind: SummaryView['kind'] } } | null;

/** While a press lasts, the first drawing of the summary and new results of the same person wait. Another person, a sign-out, or values that are taken away (a refused read, lost access) never does. */
export function summaryMayWait(drawn: Drawn, next: Drawn): boolean {
  if (drawn === null || next === null) return false;
  if (drawn.personId === null) return true;
  if (drawn.personId !== next.personId) return false;
  if (drawn.view.kind === 'loading') return true;
  return drawn.view.kind === 'content' ? next.view.kind === 'content' : next.view.kind !== 'error';
}

/** The same for the "Values to check" card, drawn as "person|number" (0 nothing, -1 failed): it stays for the same person, and only while they may still answer. */
export function countCardMayWait(drawn: string, next: string, answers: boolean): boolean {
  const who = (key: string) => key.slice(0, key.lastIndexOf('|'));
  return answers && (who(drawn) === '' || who(drawn) === who(next));
}
