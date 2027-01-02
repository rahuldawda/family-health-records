import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { callUrl, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { size, space, typeCalm } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { BackButton, Button, useColors } from '../kit.tsx';
import { Icon } from '../Icon.tsx';
import { useLook, useSide, useStacked } from '../look.ts';
import { CardLists, EmergencyCard } from './EmergencyCard.tsx';
import { useTitleCap } from '../title-cap.ts';
import { regularSizes, useRadius } from '../regular-sizes.tsx';
import { LoadState } from '../LoadState.tsx';

const PENCIL = '\u270E ';

export type CardStatus = 'online' | 'offline_saved' | 'unchecked' | 'not_saved' | 'damaged' | 'loading' | 'failed';
export interface EmergencyCardViewProps {
  name: string; age: number | null; /** 'YYYY-MM-DD': the card of the look says it in place of the age, which does not identify a person. */ born?: string | null; look: 'standard' | 'calm'; entry: 'direct' | 'list';
  card: EmergencyCardInput | null; updatedAt: string | null; status: CardStatus; copyFailed?: boolean;
  /** The last save from a form that has been left failed, or got no answer. */
  saveProblem?: 'failed' | 'unsure' | 'changed';
  /** Calm, no card: the person who can add one ("Ask <name> or switch to Standard"). */
  ownerName?: string;
  canEdit: boolean; canDial: boolean;
  onCall: (url: string) => void; onEdit: () => void; onRetry: () => void; onCopyRetry: () => void; onBack: () => void;
}

/** EC-2 the emergency card (STORY-051 AC1 to AC4, STORY-073 AC5). Order: name, age, "Last updated", the offline banner, blood group in large type, allergies, conditions, medicines, the contact, "Edit card" (Standard, editors),
 *  the disclaimer. "Call <name>" is pinned AFTER the scrolling content, so TalkBack reads it last and it never moves. It opens the dialler (a tel: link): the app never asks for CALL_PHONE. */
export function EmergencyCardView(p: EmergencyCardViewProps) {
  const radius = useRadius();
  const look = useLook() && p.look === 'standard';
  const side = useSide();
  const stacked = useStacked() && look;
  const { t } = useTranslation();
  const c = useColors();
  const reg = regularSizes(p.look === 'calm');
  const ty = p.look === 'calm' ? typeCalm : reg.type;
  const title = useTitleCap(ty.headline.size, ty.headline.lineHeight);
  const target = p.look === 'calm' ? size.targetCalm : reg.main;
  const body = { color: c.onSurface, fontSize: ty.body.size, lineHeight: ty.body.lineHeight, marginBottom: space[2] } as const;
  const note = { color: c.onSurfaceVariant, fontSize: ty.body.size, lineHeight: ty.body.lineHeight, marginBottom: space[2] } as const;
  const btn = (primary: boolean) => ({ minHeight: target, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, flexDirection: 'row', gap: space[2], borderWidth: 1.5, borderColor: primary ? c.accent : c.outline, backgroundColor: primary ? c.accent : 'transparent', paddingHorizontal: space[5], marginTop: space[2] }) as const;
  const btnText = (primary: boolean) => ({ color: primary ? c.onAccent : c.primary, fontSize: ty.label.size, lineHeight: ty.label.lineHeight, fontWeight: '500', textAlign: 'center' }) as const;
  const act = (id: string, label: string, onPress: () => void, primary: boolean) => (look
    ? <Button kind={primary ? 'primary' : 'outlined'} testID={id} label={label} onPress={onPress} />
    : <Pressable testID={id} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={btn(primary)}><Text style={btnText(primary)}>{label}</Text></Pressable>);
  const small = { minHeight: size.target, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space[3] } as const;

  const saved = p.status === 'offline_saved' || p.status === 'unchecked';
  const card = p.status === 'online' || saved ? p.card : null;
  const who = card?.contact ?? { name: '', relationship: '', phone: '' };
  const phone = who.phone;
  const url = phone ? callUrl(phone) : null;
  const showCall = !!card && !!url && p.canDial;
  // one condition for the button and for the words that name it
  const showEdit = p.canEdit && p.look === 'standard' && !!card;
  const updated = p.updatedAt ? <Text testID="ec-last-updated" style={{ ...note, marginTop: saved ? 0 : space[5], marginBottom: saved ? space[2] : 0 }}>{t('look.phone.updated', { date: formatDate(p.updatedAt) })}</Text> : null;
  const rootProps = { entry: p.entry } as Record<string, unknown>;

  return (
    <View testID="ec-card" {...rootProps} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: look ? space[2] : reg.gap.top, paddingHorizontal: side, flexDirection: 'row', flexWrap: stacked ? 'wrap' : 'nowrap', alignItems: 'center' }}>
        {/* with large text "Edit" goes under the title, at the right: beside it there is no room for the word "Emergency" */}
        <View style={{ flexGrow: 1, flexShrink: 1 }}><BackButton testID="ec-back" onPress={p.onBack} page={t('emergency.whoseTitle')} heading /></View>
        {look && showEdit ? <Pressable testID="ec-edit" accessibilityRole="button" accessibilityLabel={t('emergency.edit')} onPress={p.onEdit} style={{ minWidth: size.target, minHeight: size.target, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[2], paddingLeft: space[3], marginLeft: 'auto' }}><Icon name="edit" /><Text style={{ ...body, color: c.ink, marginBottom: 0 }}>{t('emergency.editShort')}</Text></Pressable> : null}
      </View>
      <ScrollView contentContainerStyle={{ padding: space[4], paddingTop: look ? space[1] : space[4], paddingHorizontal: side, paddingBottom: showCall ? target + space[8] : space[4] }}>
        {card ? null : <Text testID="ec-title" accessibilityRole="header" maxFontSizeMultiplier={title.maxFontSizeMultiplier} style={{ color: c.onSurface, ...title.style, fontWeight: String(ty.headline.weight) as '700' }}>{p.name || t('emergency.whoseTitle')}</Text>}
        {p.age !== null && !card ? <Text style={note}>{t('family.list.age', { age: p.age })}</Text> : null}
        {p.saveProblem && p.look === 'standard' ? <Text testID="ec-save-problem" accessibilityLiveRegion="polite" style={note}>{p.saveProblem === 'changed' ? (showEdit ? t('emergency.saveChangedOnCard') : t('emergency.saveChangedNoEdit')) : p.saveProblem === 'failed' ? (showEdit ? t('emergency.saveFailedOnCard') : t('emergency.saveFailedNoEdit')) : (showEdit ? t('emergency.saveUnsureOnCard') : t('emergency.saveUnsureNoEdit'))}</Text> : null}
        {p.status === 'online' && p.copyFailed ? (
          <View>
            <Text testID="ec-copy-failed" style={note}>{t('emergency.couldNotSave')}</Text>
            {look ? <Button kind="text" flush tight testID="ec-copy-retry" label={t('common.tryAgain')} onPress={() => p.onCopyRetry?.()} /> : <Pressable testID="ec-copy-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onCopyRetry} style={small}><Text style={btnText(false)}>{t('common.tryAgain')}</Text></Pressable>}
          </View>
        ) : null}
        {/* a saved copy says its age before anything else on it is read */}
        {saved && card ? updated : null}
        {p.status === 'offline_saved' ? <Text testID="ec-offline-saved" accessibilityLiveRegion="polite" style={note}>{t('emergency.offlineBanner')}</Text> : null}
        {p.status === 'unchecked' ? <Text testID="ec-unchecked" accessibilityLiveRegion="polite" style={note}>{t('emergency.uncheckedSaved')}</Text> : null}
        {p.status === 'not_saved' ? (
          <View><Text testID="ec-not-saved" style={body}>{t('emergency.notSavedYet')}</Text><Text style={note}>{t('emergency.notSavedYetHelp')}</Text></View>
        ) : null}
        {p.status === 'damaged' ? (
          <View>
            <Text testID="ec-damaged" style={body}>{t('emergency.damaged')}</Text>
            {act('ec-damaged-retry', t('common.tryAgain'), p.onRetry, true)}
          </View>
        ) : null}
        {p.status === 'loading' ? <Text accessibilityLiveRegion="polite" style={note}>{t('common.loading')}</Text> : null}
        {p.status === 'failed' ? (
          <LoadState on={look} retryTestID="ec-retry" onRetry={p.onRetry}>
          <View>
            <Text style={body}>{t('common.loadFailed')}</Text>
            {act('ec-retry', t('common.tryAgain'), p.onRetry, true)}
          </View>
          </LoadState>
        ) : null}
        {(p.status === 'online' || saved) && !card ? <Text testID="ec-empty" style={body}>{p.look === 'calm' ? (p.ownerName ? t('emergency.emptyCalm', { name: p.ownerName }) : t('emergency.emptyCalmNoName')) : t('emergency.empty')}</Text> : null}
        {card ? (
          <>
            <EmergencyCard name={p.name} about={look && p.born ? t('look.phone.born', { date: formatDate(p.born) }) : p.age === null ? null : t('family.list.age', { age: p.age })} card={card} calm={p.look === 'calm'} />
            {phone && !p.canDial ? <Text testID="ec-no-dialler" style={{ ...body, marginTop: space[4] }}>{t('emergency.noDialler', { number: phone })}</Text> : null}
            <CardLists card={card} calm={p.look === 'calm'} />
            {saved ? null : updated}
          </>
        ) : null}
        {p.canEdit && p.look === 'standard' && p.status === 'online' && !card ? act('ec-add', t('emergency.addCard'), p.onEdit, true) : null}
        {showEdit && !look ? <Pressable testID="ec-edit" accessibilityRole="button" accessibilityLabel={t('emergency.edit')} onPress={p.onEdit} style={btn(false)}><Text style={btnText(false)}><Text importantForAccessibility="no">{PENCIL}</Text>{t('emergency.editShort')}</Text></Pressable> : null}
        {p.status === 'unchecked' ? act('ec-retry', t('common.tryAgain'), p.onRetry, false) : null}
        <DisclaimerFooter mode={p.look} />
      </ScrollView>
      {showCall && card && url ? (
        <View style={{ paddingHorizontal: side, paddingBottom: space[4], backgroundColor: c.surface }}>
          <Pressable
            testID="ec-call" accessibilityRole="button" onPress={() => p.onCall(url)}
            accessibilityLabel={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name })}
            style={btn(true)}
          ><Icon name="call" color={c.onAccent} /><Text style={{ ...btnText(true), flexShrink: 1 }}>{t('emergency.call', { name: card.contact.name })}</Text></Pressable>
        </View>
      ) : null}
    </View>
  );
}
