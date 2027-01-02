import { Fragment, type ReactNode } from 'react';

const pieces = (word: string): ReactNode => {
  const all = word.split(/(?<=\/)/);
  return all.length < 3 ? word : all.map((x, i) => <Fragment key={i}>{i ? <wbr /> : null}{x}</Fragment>);
};

/**
 * Each word with a "/" (a unit such as "mg/dL", or "A/G") in one box. Firefox breaks a line after "/" even when the whole word fits on the next line (STORY-073 AC3); a box moves down whole and,
 * unlike `nowrap`, still breaks when the word alone is wider than the line. The characters are unchanged.
 * A unit with more than one "/" ("mL/min/1.73 m2") that is wider than its line breaks after a "/", never inside a number.
 */
export function wholeUnits(text: string): ReactNode {
  if (!text.includes('/')) return text;
  // text, word with "/", text, word with "/", ...: every second part is such a word
  const parts = [''];
  for (const part of text.split(/(\s+)/)) { if (part.includes('/')) parts.push(part, ''); else parts[parts.length - 1] += part; }
  return parts.map((part, i) => (i % 2 ? <span key={i} className="unit-whole">{pieces(part)}</span> : part));
}
