import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Button, useColors, useScale } from '../kit.tsx';
import { focusNode } from '../upload/focus.ts';
import { LoadState } from '../LoadState.tsx';

/** STORY-114: a correction was saved, but the values could not be read again: this stands in the place of the old number. TalkBack goes to it as soon as no sheet lies over it (`covered`), so it is never silent. */
export function RereadFailed(p: { words: string; covered: boolean; onRetry: () => void; testID: string; retryTestID: string; kind: 'primary' | 'outlined' }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (p.covered) return;
    // after the closed sheet has gone
    const id = setTimeout(() => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current), 100);
    return () => clearTimeout(id);
  }, [p.covered]);
  return (
    <LoadState testID={p.testID} words={p.words} lineRef={ref} retryTestID={p.retryTestID} onRetry={p.onRetry}>
    <View testID={p.testID}>
      <Text ref={ref} accessibilityRole="alert" style={{ color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight, marginBottom: space[3] }}>{p.words}</Text>
      <Button kind={p.kind} label={t('common.tryAgain')} testID={p.retryTestID} onPress={p.onRetry} />
    </View>
    </LoadState>
  );
}
