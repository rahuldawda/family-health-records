import type { ReactNode } from 'react';

/**
 * Each word with a "/" (a unit such as "mg/dL", or "A/G") in one box. Firefox breaks a line after "/" even when the whole word fits on the next line (STORY-073 AC3); a box moves down whole and,
 * unlike `nowrap`, still breaks when the word alone is wider than the line. The characters are unchanged.
 */
export function wholeUnits(text: string): ReactNode {
  if (!text.includes('/')) return text;
  return text.split(/(\S*\/\S*)/).map((part, i) => (i % 2 ? <span key={i} className="unit-whole">{part}</span> : part));
}
