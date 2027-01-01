// STORY-006, security S5-A7 R2 and R4: the one picture of a report page on the phone. Same props as the web's PageImage, except that the address must be a file in the app's own private folder: the app never shows a
// picture it did not copy there. The alt text is the only text of the picture (never a name or an address). No network request, no console output.
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { useColors } from '../appearance.tsx';
import { useRegular } from '../regular-sizes.tsx';

export interface PageHighlight { x: number; y: number; w: number; h: number }
export interface PageImageProps { uri: unknown; alt: unknown; privateDir: string; highlight?: unknown; scale?: unknown; /** The image has loaded, or cannot be: it takes no more room from now on. */ onShown?: () => void }

const NAME = /^[A-Za-z0-9._-]+$/;
/** `file://` + the private folder + `/` + one plain name: no `..`, no second scheme, no space at the ends, no other folder. */
export function isPrivateFile(uri: unknown, privateDir: unknown): uri is string {
  if (typeof uri !== 'string' || typeof privateDir !== 'string' || !privateDir.startsWith('/') || privateDir.endsWith('/')) return false;
  const prefix = `file://${privateDir}/`;
  if (!uri.startsWith(prefix)) return false;
  const name = uri.slice(prefix.length);
  return NAME.test(name) && !name.includes('..') && !/^\.+$/.test(name);
}
const frac = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export function validHighlight(h: unknown): h is PageHighlight {
  if (typeof h !== 'object' || h === null) return false;
  const { x, y, w, h: hh } = h as Record<string, unknown>;
  return frac(x) && frac(y) && frac(w) && frac(hh) && x >= 0 && y >= 0 && w > 0 && hh > 0 && x + w <= 1 && y + hh <= 1;
}
const pct = (n: number): `${number}%` => `${Math.round(n * 1000000) / 10000}%`;

export function PageImage(p: PageImageProps) {
  const { t } = useTranslation();
  const c = useColors();
  const small = useRegular().type.bodySmall;
  const [ratio, setRatio] = useState(0.75);
  const alt = typeof p.alt === 'string' && p.alt.trim() !== '' ? p.alt : null;
  if (alt === null || !isPrivateFile(p.uri, p.privateDir)) {
    return <Text testID="page-image-unavailable" style={[styles.text, { fontSize: small.size, lineHeight: small.lineHeight }, { color: c.onSurfaceVariant }]}>{t('upload.pageUnavailable')}</Text>;
  }
  const scale = frac(p.scale) && p.scale > 0 ? p.scale : 1;
  const width = pct(scale);
  return (
    <View style={styles.frame}>
      <Image
        source={{ uri: p.uri }} accessibilityLabel={alt} resizeMode="contain" style={{ width, aspectRatio: ratio }}
        onLoad={(e: { nativeEvent?: { source?: { width?: number; height?: number } } }) => { const s = e.nativeEvent?.source; if (s && s.width && s.height) setRatio(s.width / s.height); p.onShown?.(); }}
        onError={() => p.onShown?.()}
      />
      {validHighlight(p.highlight) ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width }}>
          <View
            testID="page-highlight" importantForAccessibility="no-hide-descendants" pointerEvents="none"
            style={{ position: 'absolute', left: pct(p.highlight.x), top: pct(p.highlight.y), width: pct(p.highlight.w), height: pct(p.highlight.h), borderWidth: 3, borderColor: c.primary, borderStyle: 'dashed' }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'relative', overflow: 'hidden' },
  text: { padding: space[2] },
});
