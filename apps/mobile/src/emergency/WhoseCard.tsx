import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import type { EntryRow } from '@fhr/core';
import { space, typeCalm } from '@fhr/ui';
import { BackButton, useColors } from '../kit.tsx';
import { disabledBox } from '../disabled-look.ts';
import { useLook, useSide } from '../look.ts';
import { PersonRow } from '../rows.tsx';
import { useTitleCap } from '../title-cap.ts';
import { useWordCut } from '../text-scale.tsx';
import { regularSizes, useRadius } from '../regular-sizes.tsx';

/** EC-1 "Whose card?" (STORY-051 AC1, AC3). One row per person, own person first; a row is one element for TalkBack ("Asha (you), Age 72"). Offline, a person whose card is not saved is faded, cannot be pressed
 *  and says "Available when online". No line limits and no fixed heights: at 200% text a name wraps at whole words. */
export function WhoseCard({ rows, look: asked, onOpen, onBack, othersOnline }: { rows: EntryRow[]; othersOnline?: boolean; look: 'standard' | 'calm'; onOpen: (profileId: string) => void; onBack: () => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const reg = regularSizes(asked === 'calm');
  const ty = asked === 'calm' ? typeCalm : reg.type;
  // the title the phone had to cut inside a word is drawn again at the body size (design, section 153)
  const { cut, onTextLayout } = useWordCut(t('emergency.whoseTitle'));
  const step = cut ? ty.body : ty.headline;
  const title = useTitleCap(step.size, step.lineHeight);
  const look = useLook() && asked === 'standard';
  const side = useSide();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: reg.gap.top, paddingHorizontal: side }}><BackButton testID="ec-whose-back" onPress={onBack} /></View>
      <ScrollView contentContainerStyle={{ padding: space[4], paddingTop: look ? space[2] : space[4], paddingHorizontal: side }}>
        <Text testID="ec-whose-title" accessibilityRole="header" onTextLayout={onTextLayout} maxFontSizeMultiplier={title.maxFontSizeMultiplier} style={{ color: c.onSurface, ...title.style, fontWeight: look ? '400' : '500', marginBottom: space[4] }}>{t('emergency.whoseTitle')}</Text>
        <View testID="ec-whose" style={look ? null : { backgroundColor: c.surfaceContainer, borderRadius: radius.md, overflow: 'hidden' }}>
          {rows.map((r, i) => {
            const age = r.age === null ? null : t('family.list.age', { age: r.age });
            const you = t('family.list.you');
            const name = r.isYou ? [r.name, you].join(' ') : r.name;
            const online = t('emergency.availableOnline');
            const label = (r.available ? [name, age] : [name, age, online]).filter((x): x is string => x !== null).join(', ');
            if (look) return <PersonRow key={r.profileId} testID={`ec-person-${r.profileId}`} name={r.name} you={r.isYou ? you : undefined} off={!r.available} label={label} onPress={() => { if (r.available) onOpen(r.profileId); }} lines={[...(age === null ? [] : [{ text: age }]), ...(r.available ? [] : [{ text: online, testID: `ec-person-${r.profileId}-offline` }])]} />;
            return (
              <Pressable
                key={r.profileId} testID={`ec-person-${r.profileId}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !r.available }} disabled={!r.available}
                onPress={() => onOpen(r.profileId)}
                style={{ minHeight: reg.row, justifyContent: 'center', paddingVertical: space[3], paddingHorizontal: space[4], borderTopWidth: i > 0 ? 1 : 0, borderColor: c.outlineVariant, ...(r.available ? null : disabledBox(c, false)) }}
              >
                {asked === 'calm' ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: r.available ? c.accent : c.surfaceContainerHigh, alignItems: 'center', justifyContent: 'center', marginBottom: space[1] }}><Text style={{ color: r.available ? c.onAccent : c.onSurfaceVariant, fontSize: ty.title.size, fontWeight: '700' }}>{r.name.trim().charAt(0).toUpperCase()}</Text></View> : null}
                <Text style={{ color: r.available ? c.onSurface : c.onSurfaceVariant, fontSize: ty.title.size, lineHeight: ty.title.lineHeight, fontWeight: '500' }}>{name}</Text>
                {age === null ? null : <Text style={{ color: c.onSurfaceVariant, fontSize: ty.body.size, lineHeight: ty.body.lineHeight }}>{age}</Text>}
                {r.available ? null : <Text testID={`ec-person-${r.profileId}-offline`} style={{ color: c.onSurfaceVariant, fontSize: ty.body.size, lineHeight: ty.body.lineHeight }}>{t('emergency.availableOnline')}</Text>}
              </Pressable>
            );
          })}
          {othersOnline ? (
            <View testID="ec-others-offline" accessibilityLabel={[t('emergency.otherCards'), t('emergency.availableOnline')].join(', ')} accessible accessibilityState={{ disabled: true }} style={{ minHeight: reg.row, justifyContent: 'center', paddingVertical: space[3], ...(look ? { minHeight: 64 } : { paddingHorizontal: space[4], ...disabledBox(c, false) }) }}>
              <Text style={{ color: look ? c.ink3 : c.onSurfaceVariant, fontSize: ty.title.size, lineHeight: ty.title.lineHeight, fontWeight: look ? '400' : '500' }}>{t('emergency.otherCards')}</Text>
              <Text style={{ color: c.onSurfaceVariant, ...(look ? { fontSize: ty.bodySmall.size, lineHeight: ty.bodySmall.lineHeight } : { fontSize: ty.body.size, lineHeight: ty.body.lineHeight }) }}>{t('emergency.availableOnline')}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
