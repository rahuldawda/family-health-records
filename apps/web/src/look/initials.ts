const first = (word: string): string => new Intl.Segmenter('en-IN', { granularity: 'grapheme' }).segment(word)[Symbol.iterator]().next().value?.segment ?? '';
/** "Asha Rao" as "AR", as a reader of the script sees the letters (a vowel sign stays with its consonant). One word gives one letter. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== '');
  return [words[0], words.length > 1 ? words[words.length - 1] : undefined].map((w) => (w ? first(w) : '')).join('').toLocaleUpperCase('en-IN');
}
