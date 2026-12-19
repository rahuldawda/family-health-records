// Small building blocks shared by the slice 2 screens: the screen frame, text styles and the three button kinds (tokens.md sections 2, 5, 6).
// Calm scale (22 sp text, 64 dp buttons) is used for everyone on sign-in, invite and lock screens: no look has been chosen yet (design-manager approved).
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, radius, size, space, type ColorScheme, typeCalm } from '@fhr/ui';

export function useColors(): ColorScheme {
  return color[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
const weight = (w: number) => String(w) as TextStyle['fontWeight'];

/**
 * The screen frame. The text scrolls; the action buttons (`footer`) stay fixed under it, so the main action is always on screen, even on a small
 * phone or at 200% text. `header` is the same for Back: fixed above the text, so Back never scrolls away and sits in the same place on every screen. The footer keeps the bottom safe-area inset and scrolls on its own only if it ever outgrows 45% of the screen.
 */
export function Screen({ children, footer, header }: { children: ReactNode; footer?: ReactNode; header?: ReactNode }) {
  const c = useColors();
  // targetSdk 36 draws edge to edge: keep content clear of the status and navigation bars.
  const insets = useSafeAreaInsets();
  const side = { paddingLeft: insets.left + space[4], paddingRight: insets.right + space[4] };
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      {header ? <View style={{ paddingTop: insets.top + space[2], ...side }}>{header}</View> : null}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: header ? space[2] : insets.top + space[6], paddingBottom: footer ? space[3] : insets.bottom + space[4], ...side }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <ScrollView
          style={{ flexGrow: 0, maxHeight: '45%', backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.outlineVariant }}
          contentContainerStyle={{ paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}
        >
          {footer}
        </ScrollView>
      ) : null}
    </View>
  );
}

export function Title({ children, testID, error }: { children: ReactNode; testID?: string; error?: boolean }) {
  const c = useColors();
  return (
    <View style={styles.titleRow}>
      {error ? <ErrorIcon /> : null}
      <Text accessibilityRole="header" testID={testID} style={[styles.title, styles.flex, { color: error ? c.error : c.onSurface }]}>{children}</Text>
    </View>
  );
}

export function Body({ children, testID, muted, live }: { children: ReactNode; testID?: string; muted?: boolean; live?: boolean }) {
  const c = useColors();
  return <Text testID={testID} accessibilityLiveRegion={live ? 'polite' : undefined} style={[styles.body, { color: muted ? c.onSurfaceVariant : c.onSurface }]}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text accessibilityRole="header" style={[styles.heading, { color: c.onSurface }]}>{children}</Text>;
}

export function Banner({ children, testID, error }: { children: ReactNode; testID?: string; error?: boolean }) {
  const c = useColors();
  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={[styles.banner, styles.titleRow, { backgroundColor: error ? c.errorContainer : c.primaryContainer }]}>
      {error ? <ErrorIcon /> : null}
      <Text style={[styles.body, styles.flex, { color: error ? c.onErrorContainer : c.onPrimaryContainer, marginBottom: 0 }]}>{children}</Text>
    </View>
  );
}

/** A decorative mark next to error words; the words carry the meaning, so TalkBack skips it. */
function ErrorIcon() {
  const { t } = useTranslation();
  const c = useColors();
  // A separate element beside the words (never nested in them), hidden from TalkBack: the words say it is an error.
  return <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.icon, { color: c.error }]}>{t('common.iconError')}</Text>;
}

/** Labelled Back: arrow icon plus the word, 64 dp (design-manager B3). */
export function BackButton({ onPress, testID }: { onPress: () => void; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} testID={testID} onPress={onPress} style={[styles.button, { borderColor: 'transparent', flexDirection: 'row', alignSelf: 'flex-start' }]}>
      <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, { color: c.primary, marginRight: space[2] }]}>{t('common.iconBack')}</Text>
      <Text style={[styles.buttonText, { color: c.primary }]}>{t('common.back')}</Text>
    </Pressable>
  );
}

type Kind = 'primary' | 'outlined' | 'text';
export function Button({ kind, label, onPress, testID, disabled, icon }: { kind: Kind; label: string; onPress: () => void; testID?: string; disabled?: boolean; icon?: string }) {
  const c = useColors();
  const bg = kind === 'primary' ? c.primary : 'transparent';
  const fg = kind === 'primary' ? c.onPrimary : c.primary;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled ?? false }} testID={testID}
      onPress={disabled ? undefined : onPress}
      style={[styles.button, { flexDirection: 'row', backgroundColor: bg, borderColor: kind === 'text' ? 'transparent' : c.primary, opacity: disabled ? 0.7 : 1 }]}
    >
      {icon ? <Text importantForAccessibility="no" accessibilityElementsHidden style={[styles.buttonText, { color: fg, marginRight: space[2] }]}>{icon}</Text> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  flex: { flex: 1 },
  icon: { fontSize: typeCalm.headline.size, lineHeight: typeCalm.headline.lineHeight, fontWeight: '700', marginRight: space[2] },
  title: { fontSize: typeCalm.headline.size, lineHeight: typeCalm.headline.lineHeight, fontWeight: weight(typeCalm.headline.weight), marginBottom: space[4] },
  heading: { fontSize: typeCalm.title.size, lineHeight: typeCalm.title.lineHeight, fontWeight: weight(typeCalm.title.weight), marginTop: space[5], marginBottom: space[2] },
  body: { fontSize: typeCalm.body.size, lineHeight: typeCalm.body.lineHeight, fontWeight: weight(typeCalm.body.weight), marginBottom: space[4] },
  banner: { padding: space[4], borderRadius: radius.md, marginBottom: space[4] },
  button: {
    minHeight: size.targetCalm, justifyContent: 'center', alignItems: 'center', borderRadius: radius.full, borderWidth: 2,
    paddingHorizontal: space[5], marginTop: space[4],
  },
  buttonText: { fontSize: typeCalm.label.size, lineHeight: typeCalm.label.lineHeight, fontWeight: weight(typeCalm.label.weight), textAlign: 'center' },
});

/** A settings sub-screen waiting for its data, with a labelled Back. */
export function SettingsLoading(p: { onBack: () => void; failed: boolean; onRetry: () => void; title: string; retry: string; loading: string }) {
  return (
    <Screen header={<BackButton testID="settings-back" onPress={p.onBack} />}>
      <Title>{p.title}</Title>
      {p.failed ? <Button kind="primary" onPress={p.onRetry} label={p.retry} /> : <Body>{p.loading}</Body>}
    </Screen>
  );
}
