// STORY-108 AC14, design contract S5-A12 section 2: which lines the saved screen (UP-9) shows about the values, and in which order. One rule for the web and Android; each app gives the words.
// Counts only: no value, name or date goes through here.

import type { ValuesOutcome } from './upload-job.ts';

export type ValueLine =
  | { kind: 'read' | 'allInTrends' | 'someInTrends' | 'pagesUnread'; count: number }
  /** `trends`: the report has a date, so the second sentence (they show in Trends only after they are checked) belongs in the same paragraph. */
  | { kind: 'waiting'; count: number; trends: boolean; /** At least one of them cannot be drawn as read: the second sentence says only "if the app can put them on a chart". */ maybe?: true }
  /** Every value the app read waits and the report has a date: one sentence in place of "read" and "waiting", which would say the same number twice (STORY-122). `maybe` as above. */
  | { kind: 'allWaiting'; count: number; maybe?: true }
  | { kind: 'noDate' | 'none' | 'unreadable' | 'notSaved' | 'notRead' | 'rowsUnread' | 'ownCopy' };

export function valueLines(r: { kind: string; hasText?: boolean; values?: ValuesOutcome }): ValueLine[] {
  const v = r.values;
  if (v ? v.state === 'not_read' : r.kind === 'photo' || r.hasText === false) return [{ kind: 'notRead' }];
  if (!v) return [];
  if (v.state === 'unreadable') return [{ kind: 'unreadable' }];
  if (v.state === 'not_saved') return [{ kind: 'notSaved' }];
  const unread: ValueLine[] = [
    ...(v.unreadPages > 0 ? [{ kind: 'pagesUnread' as const, count: v.unreadPages }] : []),
    ...(v.unreadRows > 0 ? [{ kind: 'rowsUnread' as const }] : []),
  ];
  if (v.state === 'none') return [{ kind: 'none' }, ...unread];
  const accepted = v.count - v.toCheck;
  const own: ValueLine[] = unread.length > 0 ? [{ kind: 'ownCopy' }] : [];
  const maybe = v.dated && v.undrawable ? { maybe: true as const } : {};
  if (v.dated && accepted === 0 && v.toCheck > 0) return [{ kind: 'allWaiting', count: v.count, ...maybe }, ...unread, ...own];
  const lines: ValueLine[] = [{ kind: 'read', count: v.count }];
  // "in Trends" is said only of values Trends can draw: a report without a date draws none
  if (!v.dated) lines.push({ kind: 'noDate' });
  else if (accepted > 0) lines.push({ kind: v.toCheck === 0 ? 'allInTrends' : 'someInTrends', count: accepted });
  if (v.toCheck > 0) lines.push({ kind: 'waiting', count: v.toCheck, trends: v.dated, ...maybe });
  return [...lines, ...unread, ...own];
}
