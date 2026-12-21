import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ChoicePerson } from '@fhr/core';
import { radius, space, size } from '@fhr/ui';
import { useColors } from '../kit.tsx';

export interface WhoseSheetProps {
  /** Exactly what the server listed, own person first. The sheet never adds or removes a row; a child waiting and a withdrawn adult are listed but cannot be chosen. */
  people: ChoicePerson[];
  selectedId: string | null;
  everyone?: boolean;
  /** Reports only: the first row is "Everyone". */
  showEveryone?: boolean;
  status?: 'ready' | 'loading' | 'error';
  online?: boolean;
  onPick: (id: string) => void;
  onPickEveryone?: () => void;
  onClose: () => void;
  onRetry?: () => void;
}

const ROW_MIN = 72;
const initialsOf = (name: string): string => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w[w.length - 1]?.[0] ?? '') : '')).toUpperCase();
};

/** CM-4 "Whose reports?" (S5-B4, Android): a bottom sheet. System Back closes it; "Close" is there for TalkBack users. Rows are 72 dp; selected is a check and the word. */
export function WhoseSheet(p: WhoseSheetProps) {
  const { t } = useTranslation();
  const c = useColors();
  const online = p.online ?? true;
  const status = p.status ?? 'ready';
  const off = (selected: boolean) => !online && !selected;
  const body = { color: c.onSurface, fontSize: 18, lineHeight: 26 } as const;
  const note = { color: c.onSurfaceVariant, fontSize: 16, lineHeight: 22 } as const;

  const Row = (r: { id: string; testID: string; selected: boolean; disabled: boolean; onPress: () => void; mark: string; children: React.ReactNode; label: string }) => (
    <Pressable
      testID={r.testID} accessibilityRole="button" accessibilityLabel={r.label} accessibilityState={{ selected: r.selected, disabled: r.disabled }}
      onPress={r.onPress}
      style={{ minHeight: ROW_MIN, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2], paddingHorizontal: space[3], borderRadius: radius.md, backgroundColor: r.selected ? c.primaryContainer : 'transparent' }}
    >
      <View importantForAccessibility="no" accessibilityElementsHidden style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceContainer, alignItems: 'center', justifyContent: 'center', marginRight: space[3] }}>
        <Text style={{ color: c.onSurface, fontWeight: '700', fontSize: 18 }}>{r.mark}</Text>
      </View>
      <View style={{ flex: 1 }}>{r.children}</View>
    </Pressable>
  );
  const Selected = ({ id }: { id: string }) => <Text testID={`whose-selected-${id}`} style={[body, { fontWeight: '700' }]}>{`\u2713 ${t('person.selected')}`}</Text>;

  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <View testID="whose-sheet" accessibilityViewIsModal accessibilityLabel={t('person.sheet.title')} style={{ backgroundColor: c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" testID="whose-title" style={[body, { flex: 1, fontSize: 22, lineHeight: 30, fontWeight: '700' }]}>{t('person.sheet.title')}</Text>
            <Pressable testID="whose-close" accessibilityRole="button" accessibilityLabel={t('person.sheet.close')} onPress={p.onClose} style={{ minHeight: size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
              <Text style={[body, { color: c.primary }]}>{t('person.sheet.close')}</Text>
            </Pressable>
          </View>
          {status === 'loading' ? <Text testID="whose-loading" accessibilityLiveRegion="polite" style={body}>{t('person.loading')}</Text> : null}
          {status === 'error' ? (
            <View testID="whose-error" accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={body}>{t('person.loadFailed')}</Text>
              <Pressable testID="whose-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onRetry} style={{ minHeight: ROW_MIN, justifyContent: 'center', alignItems: 'center', borderRadius: 999, backgroundColor: c.primary, marginTop: space[3] }}>
                <Text style={[body, { color: c.onPrimary }]}>{t('common.tryAgain')}</Text>
              </Pressable>
            </View>
          ) : null}
          {status === 'ready' ? (
            <ScrollView testID="whose-list" accessibilityRole="list">
              {p.showEveryone ? (
                <View style={{ borderBottomWidth: 2, borderBottomColor: c.outline, paddingBottom: space[1], marginBottom: space[1] }}>
                  <Row
                    id="everyone" testID="whose-row-everyone" selected={p.everyone === true} disabled={off(p.everyone === true)} mark={'\u2605'}
                    label={`${t('person.everyone')}. ${t('person.everyoneLine')}`}
                    onPress={() => { if (off(p.everyone === true)) return; if (p.everyone) p.onClose(); else p.onPickEveryone?.(); }}
                  >
                    <Text style={[body, { fontWeight: '700' }]}>{t('person.everyone')}</Text>
                    <Text style={note}>{t('person.everyoneLine')}</Text>
                    {off(p.everyone === true) ? <Text testID="whose-offline-reason-everyone" style={note}>{t('family.needsConnection')}</Text> : null}
                    {p.everyone ? <Selected id="everyone" /> : null}
                  </Row>
                </View>
              ) : null}
              {p.people.map((x) => {
                const selected = !p.everyone && x.id === p.selectedId;
                const blocked = x.waiting === true || x.withdrawn === true;
                const offline = off(selected);
                const disabled = blocked || offline;
                return (
                  <Row
                    key={x.id} id={x.id} testID={`whose-row-${x.id}`} selected={selected} disabled={disabled} mark={initialsOf(x.name)}
                    label={`${x.name}${x.isYou ? ` ${t('family.list.you')}` : ''}, ${t('family.list.age', { age: x.age })}${selected ? `, ${t('person.selected')}` : ''}`}
                    onPress={() => { if (selected) p.onClose(); else if (!disabled) p.onPick(x.id); }}
                  >
                    <Text style={body}><Text style={{ fontWeight: '700' }}>{x.name}</Text>{x.isYou ? ` ${t('family.list.you')}` : ''}<Text style={note}>{` ${t('family.list.age', { age: x.age })}`}</Text></Text>
                    {x.waiting ? <Text testID={`whose-waiting-${x.id}`} style={note}>{t('family.list.waiting')}</Text> : null}
                    {x.withdrawn ? <Text testID={`whose-withdrawn-${x.id}`} style={note}>{t('family.withdraw.chip')}</Text> : null}
                    {offline && !blocked ? <Text testID={`whose-offline-reason-${x.id}`} style={note}>{t('family.needsConnection')}</Text> : null}
                    {selected ? <Selected id={x.id} /> : null}
                  </Row>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
