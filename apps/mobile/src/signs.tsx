// A line only TalkBack reads, and the buttons whose sign is enough to see (STORY-122).
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { Button, useScale } from './kit.tsx';

/** STORY-122: what the eye needs no words for, kept for TalkBack: a line of one point that is announced when it changes. */
export function SpokenLine({ children, testID }: { children: ReactNode; testID: string }) {
  return <Text testID={testID} accessibilityLiveRegion="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>{children}</Text>;
}

/** A button whose sign is enough to see (plus, minus, an arrow); TalkBack reads its words. In Calm the words stay on the button. */
export function SignButton({ sign, name, ...b }: { sign: 'bigger' | 'smaller' | 'back' | 'on'; name: string; testID: string; disabled?: boolean; onPress: () => void }) {
  const calm = useScale().calm;
  return <Button kind="outlined" label={calm ? name : SIGN[sign]} spoken={name} {...b} />;
}
export const SIGN = { bigger: '+', smaller: '\u2212', back: '\u2190', on: '\u2192' } as const;
