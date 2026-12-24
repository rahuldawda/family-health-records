/** True when a drawn line ends in the middle of a word: the next one carries on with no space, hyphen or slash between. `lines` is what `onTextLayout` reports. */
export const wordSplit = (lines: readonly { text: string }[]): boolean =>
  lines.some((line, i) => i < lines.length - 1 && /[^\s\-/]$/.test(line.text) && /^\S/.test(lines[i + 1]!.text));
