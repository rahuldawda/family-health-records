// STORY-006 AC5: the sizes line. 1 MB is 1,000,000 bytes (the unit of the limit copy too): one decimal from 1 MB up, whole KB below; two decimals when both would read the same.
export type SizeText = { unit: 'mb' | 'kb'; n: string };
const MB = 1_000_000;
const nf = (digits: number) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export function sizeText(bytes: number, decimals = 1): SizeText {
  if (bytes >= MB) return { unit: 'mb', n: nf(decimals).format(bytes / MB) };
  return { unit: 'kb', n: nf(0).format(Math.round(bytes / 1000)) };
}
/** The two sizes of "Made smaller: A to B.": when both round to the same text, two decimals tell them apart. */
export function sizePair(before: number, after: number): [SizeText, SizeText] {
  const a = sizeText(before); const b = sizeText(after);
  return a.unit === b.unit && a.n === b.n ? [sizeText(before, 2), sizeText(after, 2)] : [a, b];
}
export const megabytes = (bytes: number): number => Math.round((bytes / MB) * 10) / 10;
