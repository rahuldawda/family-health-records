import { type TextStyle } from 'react-native';
import { Text } from './text.tsx';
import { useWordCut } from './text-scale.tsx';

/** A marker name drawn large (design, sections 146 and 148): when the phone had to cut it inside a word, it is drawn again medium, with `tight` (never under the body size). */
export function MarkerName({ name, style, tight, testID }: { name: string; style: TextStyle; tight?: TextStyle; testID?: string }) {
  const { cut, onTextLayout } = useWordCut(name);
  return (
    <Text testID={testID} onTextLayout={onTextLayout} style={cut ? { ...style, ...tight, fontWeight: '500' } : style}>{name}</Text>
  );
}
