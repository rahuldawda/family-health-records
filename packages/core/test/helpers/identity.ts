// A report says whose it is and of which day. Synthetic pages built by the STORY-108 tests often leave that out; since a file that is not certain waits as a whole (certain-file.ts), this adds
// the two lines at the foot of every page (each page is judged by itself too), each only when the file has none of its own.
import type { PositionedText } from '../../src/extraction/parse.ts';

export function withIdentity(pages: readonly PositionedText[]): PositionedText[] {
  const all = pages.flatMap((p) => p.items.map((i) => i.text)).join('\n');
  const lines = [
    ...(/patient.{0,3}name|client name|^name\b|\bpt\.? name|alpha synthetic/im.test(all) ? [] : ['Patient Name: Alpha Synthetic']),
    ...(/\d{2}[-/]\d{2}[-/]\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2} \d{4}/.test(all) ? [] : ['Sample Date: 12-01-2026']),
  ];
  return pages.map((p) => (p.items.every((i) => i.text.trim() === '') ? p : { ...p, items: [...p.items, ...lines.map((text, k) => ({ text, x: 40, y: p.height - 16 - 14 * k, w: text.length * 5, h: 10 }))] }));
}
