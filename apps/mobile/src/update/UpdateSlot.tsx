import { useSyncExternalStore } from 'react';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { useColors } from '../kit.tsx';
import { updateStore } from './store.ts';

/** A screen this short for its text (320x640 at 200%) has no room above the title: the banner then follows the emergency card. */
export function bannerAfterEmergency(height: number, fontScale: number): boolean {
  return height / fontScale < 500;
}

/** STORY-089: "Update available" on Home. Home mounts it twice (top, and after the emergency card); one of the two draws. Nothing here moves TalkBack focus. */
export function UpdateSlot({ look = 'standard', at }: { look?: 'standard' | 'calm'; at: 'top' | 'after-emergency' }) {
  const { t } = useTranslation();
  const c = useColors();
  const { height, fontScale } = useWindowDimensions();
  const offer = useSyncExternalStore(updateStore.subscribe, updateStore.offer, updateStore.offer);
  if (!offer || (at === 'after-emergency') !== bannerAfterEmergency(height, fontScale)) return null;
  const calm = look === 'calm';
  const ty = calm ? typeCalm : type;
  const label = { fontSize: ty.label.size, lineHeight: ty.label.lineHeight, fontWeight: '500', textAlign: 'center' } as const;
  const button = { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, paddingHorizontal: space[5], paddingVertical: space[2], marginTop: space[2] } as const;
  return (
    <View testID="update-banner" collapsable={false} style={{ alignSelf: 'stretch', backgroundColor: c.primaryContainer, borderRadius: radius.md, padding: space[4], marginBottom: space[4] }}>
      <Text testID="update-banner-text" style={{ color: c.onPrimaryContainer, fontSize: ty.body.size, lineHeight: ty.body.lineHeight }}>{t('update.banner', { version: offer.version })}</Text>
      <Pressable testID="update-download" accessibilityRole="button" accessibilityLabel={t('update.download')} onPress={() => { void Linking.openURL(offer.downloadUrl).catch(() => {}); }} style={{ ...button, minHeight: calm ? size.targetCalm : size.targetMain, backgroundColor: c.primary }}>
        <Text style={{ ...label, color: c.onPrimary }}>{t('update.download')}</Text>
      </Pressable>
      <Pressable testID="update-dismiss" accessibilityRole="button" accessibilityLabel={t('common.notNow')} onPress={() => void updateStore.dismiss()} style={{ ...button, minHeight: calm ? size.targetCalm : size.target }}>
        <Text style={{ ...label, color: c.onPrimaryContainer }}>{t('common.notNow')}</Text>
      </Pressable>
    </View>
  );
}
