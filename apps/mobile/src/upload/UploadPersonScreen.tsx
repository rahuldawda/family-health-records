// UP-2 Who is this for? (after the pick): radio rows. Owner and caregiver may choose anyone; a member only themselves (the others are listed, disabled, with the reason); a child still waiting for consent is disabled.
import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { UploadFrame } from './frame.tsx';
import { Avatar, ChoiceMark, Body, Button, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { disabledBox } from '../disabled-look.ts';
import { useFocusKey, useMissing } from '../missing.ts';
import { stillPress } from '../still-press.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';

export interface UploadPerson { id: string; name: string; isYou?: boolean; waiting?: boolean; /** Consent withdrawn: never listed, compared or named. */ withdrawn?: boolean }
export interface UploadPersonProps { people: UploadPerson[]; onlyId: string | null; chosen: string | null; look?: Scale; onChoose: (id: string) => void; onContinue: () => void; onCancel: () => void }

export function PersonRow({ person, chosen, off, reason, onChoose, focusKey }: { /** Each new number above 0 puts TalkBack focus on it. */ focusKey?: number; person: UploadPerson; chosen: boolean; off: boolean; reason: string | null; onChoose: () => void }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const node = useRef<ComponentRef<typeof View>>(null);
  useFocusKey(node, focusKey);
  const you = person.isYou ? t('family.list.you') : null;
  if (sc.look) return (
    <Pressable
      accessibilityRole="radio" accessibilityLabel={[person.name, you, reason].filter(Boolean).join(' ')} accessibilityState={{ checked: chosen, disabled: off }} testID={`upload-person-${person.id}`} {...stillPress(off ? undefined : onChoose)}
      style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingVertical: space[2] }}
    >
      <Avatar name={person.name} off={off} />
      <View style={{ flexGrow: 1, flexShrink: 1 }}>
        <Text style={{ ...sc.body, color: off ? c.ink3 : c.ink }}>{person.name}{you ? <Text style={{ color: c.ink3 }}>{` ${you}`}</Text> : null}</Text>
        {reason ? <Text style={{ ...sc.small, color: c.ink2 }}>{reason}</Text> : null}
      </View>
      <View style={{ marginLeft: space[3] }}><ChoiceMark on={chosen} round last off={off} /></View>
    </Pressable>
  );
  return (
    <Pressable
      ref={node} accessibilityRole="radio" accessibilityLabel={[person.name, you, reason].filter(Boolean).join(' ')} accessibilityState={{ checked: chosen, disabled: off }} testID={`upload-person-${person.id}`} {...stillPress(off ? undefined : onChoose)}
      style={[styles.row, { borderRadius: radius.md }, { minHeight: reg.row, borderColor: chosen ? c.primary : c.outlineVariant, backgroundColor: chosen ? c.primaryContainer : 'transparent' }, off ? disabledBox(c, false) : null]}
    >
      <View importantForAccessibility="no" style={[styles.mark, { borderColor: off ? c.onSurfaceVariant : c.primary, backgroundColor: chosen ? c.accent : 'transparent' }]} />
      <View style={styles.flex}>
        <Text style={[sc.body, { color: off ? c.onSurfaceVariant : c.onSurface, fontWeight: '700' }]}>{person.name}{you ? ` ${you}` : ''}</Text>
        {reason ? <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{reason}</Text> : null}
      </View>
    </Pressable>
  );
}

export function UploadPersonScreen(p: UploadPersonProps) {
  const { t } = useTranslation();
  const limited = p.onlyId !== null;
  const missing = useMissing(p.chosen === null ? { field: 'person', words: t('upload.chooseFirst') } : null);
  // the first person who can be chosen
  const firstId = p.people.find((x) => x.waiting !== true && (!limited || x.id === p.onlyId))?.id;
  return (
    <UploadFrame
      onBack={p.onCancel}
      look={p.look} testID="upload-person-screen"
      footer={<>
        {missing.words ? <Body muted live testID="upload-person-reason">{missing.words}</Body> : null}
        <Button kind="primary" testID="upload-continue" label={t('upload.personContinue')} onPress={() => { if (!missing.ask()) p.onContinue(); }} />
        <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} />
      </>}
    >
      <Title focus testID="upload-person-title">{t('upload.personTitle')}</Title>
      {p.people.map((x) => {
        const blocked = limited && x.id !== p.onlyId;
        const off = x.waiting === true || blocked;
        return <PersonRow key={x.id} person={x} chosen={p.chosen === x.id} off={off} reason={x.waiting ? t('upload.personNeedsConsent') : blocked ? t('upload.personOnlyOwner', { name: x.name }) : null} onChoose={() => p.onChoose(x.id)} focusKey={x.id === firstId ? missing.key('person') : 0} />;
      })}
      {limited ? <Body muted>{t('upload.personOnlyYou')}</Body> : null}
    </UploadFrame>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', padding: space[3], marginBottom: space[2], borderWidth: 2 },
  flex: { flex: 1 },
  mark: { width: 24, height: 24, borderWidth: 2, borderRadius: 12, marginRight: space[3] },
});
