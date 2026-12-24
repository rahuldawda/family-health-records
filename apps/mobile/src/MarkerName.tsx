import { useState } from 'react';
import { Text, type TextStyle } from 'react-native';
import { wordSplit } from './review/word-split.ts';

/** A marker name drawn large (design, sections 146 and 148): when the phone had to cut it inside a word, it is drawn again medium, with `tight` (never under the body size). */
export function MarkerName({ name, style, tight, testID }: { name: string; style: TextStyle; tight?: TextStyle; testID?: string }) {
  const [cut, setCut] = useState<string | null>(null);
  return (
    <Text testID={testID} onTextLayout={(e) => { if (wordSplit(e.nativeEvent.lines)) setCut(name); }} style={cut === name ? { ...style, ...tight, fontWeight: '500' } : style}>{name}</Text>
  );
}
