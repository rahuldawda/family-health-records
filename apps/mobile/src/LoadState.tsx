// STORY-132 (docs/design/look/components.md section 13): what a page shows instead of its content, drawn the same everywhere in the look: a failed read, no connection, still loading, nothing there yet, and the line that leads
// to the values to check. Calm and a person in Calm keep what each page had: that is given as `children` (or is not drawn through here at all).
import { createContext, useContext, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { size, space } from '@fhr/ui';
import { EndArrow, Icon } from './Icon.tsx';
import { Button, useColors, useScale } from './kit.tsx';
import { useLook } from './look.ts';
import { Text } from './text.tsx';
import type { AddReportEntry } from './upload/UploadHost.tsx';

export interface LoadStateProps {
  /** No connection, in place of an error. */ offline?: boolean;
  /** The notice "Offline. This page needs a connection." stands at the top of the page: here only "Try again". */ noticeAbove?: boolean;
  /** In place of "This did not load." */ words?: string;
  testID?: string; /** The id of the words themselves. */ wordsTestID?: string; retryTestID?: string;
  onRetry?: () => void; disabled?: boolean; lineRef?: Ref<ComponentRef<typeof Text>>;
  /** False where the page says itself when it is in Calm (`look="calm"`). */ on?: boolean;
  /** What Calm draws. */ children?: ReactNode;
}
/** A read that failed, or no connection: icon and words, and below them "Try again" with a line, as wide as its words. No box. */
export function LoadState({ offline, noticeAbove, words, testID, wordsTestID, retryTestID, onRetry, disabled, lineRef, on, children }: LoadStateProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const look = useLook() && on !== false;
  if (!look && children !== undefined) return <>{children}</>;
  const line = !(offline && noticeAbove);
  return (
    <View testID={testID} accessibilityRole={offline ? undefined : 'alert'} accessibilityLiveRegion="polite" style={{ marginVertical: space[4] }}>
      {line ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
          <Icon name={offline ? 'offline' : 'error'} color={offline ? c.ink : c.error} />
          <Text ref={lineRef} testID={wordsTestID} style={{ ...sc.body, color: c.ink, fontWeight: '500', flexShrink: 1 }}>{words ?? (offline ? t('family.needsConnection') : t('common.loadFailed'))}</Text>
        </View>
      ) : null}
      {onRetry ? <View style={{ alignItems: 'flex-start', marginTop: line ? space[4] : 0 }}><Button kind="outlined" tight testID={retryTestID} label={t('common.tryAgain')} disabled={disabled} onPress={onRetry} /></View> : null}
    </View>
  );
}

/** Loading: the words, then still grey lines in the shape of the rows. Nothing moves, and TalkBack hears only the words. */
export function LoadingRows({ words, testID, on, children }: { words: string; testID?: string; on?: boolean; /** What Calm draws. */ children?: ReactNode }) {
  const c = useColors();
  const sc = useScale();
  const look = useLook() && on !== false;
  if (!look && children !== undefined) return <>{children}</>;
  const bar = (width: number) => <View style={{ width, height: 12, borderRadius: 4, backgroundColor: c.line }} />;
  return (
    <View>
      <Text testID={testID} accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink2, marginBottom: space[2] }}>{words}</Text>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {[120, 88, 104].map((w) => <View key={w} style={{ height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>{bar(w)}{bar(48)}</View>)}
      </View>
    </View>
  );
}

const Entry = createContext<AddReportEntry | undefined>(undefined);
/** The way to "Add a report" for an empty page; WithTabs gives it. */
export const AddEntryProvider = Entry.Provider;

/** Nothing there yet: the title in 24 and one filled "Add a report". Who may not add sees no button. */
export function EmptyPage({ title, testID, children, calm, on, button }: { title: string; testID?: string; /** What stands below it. */ children?: ReactNode; /** What Calm draws in place of the title. */ calm?: ReactNode; on?: boolean; /** The page brings its own button. */ button?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const add = useContext(Entry);
  const look = useLook() && on !== false;
  if (!look) return <>{calm}{children}</>;
  return (
    <View style={{ marginTop: space[6], gap: space[4], alignItems: 'flex-start' }}>
      <Text testID={testID} accessibilityRole="header" style={{ ...sc.title, color: c.ink }}>{title}</Text>
      {children}
      {add?.canAdd && !button ? <Button kind="primary" tight testID={testID ? `${testID}-add` : undefined} label={t('upload.open')} onPress={add.onOpen} /> : null}
    </View>
  );
}

/** "3 values to check" and its arrow: a quiet line that opens them. */
export function CheckLine({ count, testID, countTestID, onPress }: { count: number; testID: string; countTestID?: string; onPress: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = t('look.phone.toCheck', { count });
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={words} onPress={onPress} style={{ minHeight: size.target, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}>
      <Text testID={countTestID} style={{ ...sc.body, color: c.ink, flexShrink: 1 }}>{words}</Text>
      <EndArrow color={c.ink} gap={space[2]} />
    </Pressable>
  );
}
