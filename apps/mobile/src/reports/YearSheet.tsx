import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { UNDATED } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';
import { useRegular, useRadius } from '../regular-sizes.tsx';

/** "Go to year": a bottom sheet listing every group the person has (the ones not loaded yet too), "Undated" last. System Back and Close both close it. */
export function YearSheet({ years, current, onPick, onClose }: { years: string[]; current: string | null; onPick: (year: string) => void; onClose: () => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  // First focus: the current group's option (else the first).
  const first = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    const h = first.current ? findNodeHandle(first.current) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 200);
  }, []);
  const focusAt = years.includes(current ?? '') ? current : years[0];
  return (
    <Modal transparent animationType="none" visible onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
        <View testID="reports-years-sheet" accessibilityViewIsModal accessibilityLabel={t('reports.yearsTitle')} style={{ backgroundColor: c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" testID="reports-years-title" style={[sc.heading, { flex: 1, color: c.onSurface }]}>{t('reports.yearsTitle')}</Text>
            <Pressable testID="reports-years-close" accessibilityRole="button" accessibilityLabel={t('reports.yearsClose')} onPress={onClose} style={{ minHeight: sc.calm ? 64 : size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
              <Text style={[sc.body, { color: c.primary }]}>{t('reports.yearsClose')}</Text>
            </Pressable>
          </View>
          <ScrollView accessibilityRole="list">
            {years.map((y) => {
              const label = y === UNDATED ? t('reports.group.undated') : y;
              return (
                <Pressable
                  key={y} ref={y === focusAt ? first : undefined} testID={`reports-years-option-${y}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: y === current }} onPress={() => onPick(y)}
                  style={{ minHeight: sc.calm ? reg.row : reg.main, justifyContent: 'center', paddingHorizontal: space[3], backgroundColor: y === current ? c.primaryContainer : 'transparent' }}
                >
                  <Text style={[sc.body, { color: y === current ? c.onPrimaryContainer : c.onSurface, fontWeight: y === current ? '700' : '400' }]}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
