import { useEffect, useSyncExternalStore } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { size, space, typeCalm } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { updateStore } from './store.ts';
import { regularSizes, useRadius } from '../regular-sizes.tsx';

/** STORY-089: "Update available", first on Home and, also after "Not now", on About. Nothing here moves TalkBack focus. */
export function UpdateSlot({ look = 'standard', place = 'home' }: { look?: 'standard' | 'calm'; place?: 'home' | 'about' }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = regularSizes(look === 'calm');
  const view = useSyncExternalStore(updateStore.subscribe, updateStore.view, updateStore.view);
  useEffect(() => (place === 'home' ? updateStore.homeShown() : undefined), [place]);
  const offer = place === 'about' ? view.available : view.offer;
  if (!offer) return null;
  const calm = look === 'calm';
  const ty = calm ? typeCalm : reg.type;
  const words = { color: c.onPrimaryContainer, fontSize: ty.body.size, lineHeight: ty.body.lineHeight } as const;
  const label = { fontSize: ty.label.size, lineHeight: ty.label.lineHeight, fontWeight: '500', textAlign: 'center' } as const;
  const button = { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, paddingHorizontal: space[5], paddingVertical: space[2], marginTop: space[2] } as const;
  return (
    <View testID="update-banner" collapsable={false} style={{ alignSelf: 'stretch', backgroundColor: c.primaryContainer, borderRadius: radius.md, padding: space[4], marginBottom: space[4] }}>
      <Text testID="update-banner-text" style={words}>{t('update.banner', { version: offer.version })}</Text>
      <Pressable testID="update-download" accessibilityRole="button" accessibilityLabel={t('update.download')} onPress={() => { void updateStore.download(offer.downloadUrl, (url) => Linking.openURL(url)); }} style={{ ...button, minHeight: calm ? size.targetCalm : reg.main, backgroundColor: c.accent }}>
        <Text style={{ ...label, color: c.onAccent }}>{t('update.download')}</Text>
      </Pressable>
      {/* always mounted, so that TalkBack announces the words that appear in it */}
      <View accessibilityLiveRegion="polite" collapsable={false}>
        {view.download === 'started' ? <Text testID="update-next" style={{ ...words, marginTop: space[2] }}>{t('update.next')}</Text> : null}
        {view.download === 'failed' ? <Text testID="update-failed" style={{ ...words, marginTop: space[2] }}>{t('update.failed')}</Text> : null}
      </View>
      {place === 'home' ? (
        <Pressable testID="update-dismiss" accessibilityRole="button" accessibilityLabel={t('common.notNow')} onPress={() => void updateStore.dismiss()} style={{ ...button, minHeight: calm ? size.targetCalm : size.target }}>
          <Text style={{ ...label, color: c.onPrimaryContainer }}>{t('common.notNow')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
