import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { MAX_SERIES, addOptions, type Chart, type Series } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { KeyboardSafe } from '../keyboard-safe.tsx';
import { Button, useColors, useScale } from '../kit.tsx';
import { ScrollOverField } from '../scroll-over-field.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';
import { fieldBox } from '../look-forms.ts';
import { useLook } from '../look.ts';

/** TR-4: the "Add a test" sheet. Only tests with results for this person; another unit is listed with its reason and refused with the way out (A-Q13). One outer live region holds the messages. */
export function AddTest(p: { chart: Chart; series: Series[]; online: boolean; onAdd: (code: string) => void; onOpenOwn: (code: string) => void; onClose: () => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const look = useLook();
  const reg = useRegular(sc.calm);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const full = p.chart.series.length >= MAX_SERIES;
  const options = addOptions(p.chart, p.series, query);
  const body = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight } as const;
  const tick = t('common.iconTick');
  const refusedName = refused ? options.find((o) => o.code === refused)?.name ?? '' : '';
  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <KeyboardSafe style={{ backgroundColor: c.scrim }} contentStyle={{ justifyContent: 'flex-end' }}>
        <View testID="trend-add-sheet" accessibilityViewIsModal style={{ backgroundColor: look ? c.surfaceContainer : c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '90%' }}>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" testID="trend-add-title" style={{ ...body, flex: 1, fontWeight: '700' }}>{t('trends.add.title')}</Text>
            <Pressable testID="trend-add-close" accessibilityRole="button" accessibilityLabel={t('trends.add.close')} onPress={p.onClose} style={{ minHeight: size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
              <Text style={{ ...body, color: c.primary }}>{t('trends.add.close')}</Text>
            </Pressable>
          </View>
          <Text style={{ ...body, marginTop: space[2] }}>{t('trends.search')}</Text>
          <ScrollOverField>
            <TextInput testID="trend-add-search" accessibilityLabel={t('trends.search')} value={query} onChangeText={setQuery} style={{ ...body, minHeight: reg.main, borderWidth: 2, borderColor: c.outline, borderRadius: radius.md, paddingHorizontal: space[3], ...(look ? { ...fieldBox(c), marginBottom: space[3] } : null) }} />
          </ScrollOverField>
          <View testID="trend-add-live" accessibilityLiveRegion="polite">
            {full ? <Text testID="trend-limit" style={body}>{t('trends.add.limit', { max: MAX_SERIES })}</Text> : null}
            {refused ? <Text testID="trend-unit-refused" style={body}>{t('trends.add.refused', { test: refusedName })}</Text> : null}
          </View>
          {refused ? <Button kind="outlined" label={t('trends.add.openOwn')} testID="trend-open-own" onPress={() => p.onOpenOwn(refused)} /> : null}
          <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {options.length === 0 ? <Text testID="trend-add-empty" style={body}>{t('trends.add.empty')}</Text> : options.map((o) => {
              const disabled = o.reason !== null;
              const reason = o.reason === 'not_drawn' ? t('trends.add.notDrawn') : t('trends.add.differentUnit');
              const picked = o.onChart || chosen === o.code;
              const label = disabled ? [o.name, reason].join('. ') : o.name;
              return (
                <Pressable
                  key={o.code} testID={`trend-add-row-${o.code}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !disabled && picked, disabled }}
                  onPress={() => { if (o.reason === 'different_unit') { setRefused(o.code); setChosen(null); } else if (disabled) { return; } else if (!o.onChart && !full) { setRefused(null); setChosen(o.code); } }}
                  style={{ minHeight: reg.main, justifyContent: 'center', paddingHorizontal: space[3], borderBottomWidth: 1, borderBottomColor: c.outlineVariant, backgroundColor: picked ? c.primaryContainer : 'transparent', ...(look ? { borderBottomWidth: 0, paddingHorizontal: 0, minHeight: size.target, backgroundColor: 'transparent' } : null) }}
                >
                  <Text style={{ ...body, color: disabled ? c.onSurfaceVariant : c.onSurface, fontWeight: picked ? '700' : '400' }}>{picked ? [tick, o.name].join(' ') : o.name}</Text>
                  {disabled ? <Text testID={`trend-add-reason-${o.code}`} style={{ ...body, color: c.onSurfaceVariant }}>{reason}</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Button kind="primary" label={p.online ? t('trends.add.confirm') : t('trends.offline')} disabled={!p.online || !chosen || full} testID="trend-add-confirm" onPress={() => { if (chosen) p.onAdd(chosen); }} />
          </ScrollView>
        </View>
      </KeyboardSafe>
    </Modal>
  );
}
