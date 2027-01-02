import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { callUrl, type EmergencyCardInput } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { BackButton, useColors } from '../kit.tsx';
import { useTitleCap } from '../title-cap.ts';

const PENCIL = '\u270E ';

export type CardStatus = 'online' | 'offline_saved' | 'unchecked' | 'not_saved' | 'damaged' | 'loading' | 'failed';
export interface EmergencyCardViewProps {
  name: string; age: number | null; look: 'standard' | 'calm'; entry: 'direct' | 'list';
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
  const { t } = useTranslation();
  const c = useColors();
  const ty = p.look === 'calm' ? typeCalm : type;
  const title = useTitleCap(ty.headline.size, ty.headline.lineHeight);
  const target = p.look === 'calm' ? size.targetCalm : size.targetMain;
  const notRecorded = t('emergency.notRecorded');
  const body = { color: c.onSurface, fontSize: ty.body.size, lineHeight: ty.body.lineHeight, marginBottom: space[2] } as const;
  const note = { color: c.onSurfaceVariant, fontSize: ty.body.size, lineHeight: ty.body.lineHeight, marginBottom: space[2] } as const;
  const label = { color: c.onSurface, fontSize: ty.title.size, lineHeight: ty.title.lineHeight, fontWeight: '500', marginTop: space[4], marginBottom: space[1] } as const;
  const btn = (primary: boolean) => ({ minHeight: target, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 1.5, borderColor: primary ? c.primary : c.outline, backgroundColor: primary ? c.primary : 'transparent', paddingHorizontal: space[5], marginTop: space[2] }) as const;
  const btnText = (primary: boolean) => ({ color: primary ? c.onPrimary : c.primary, fontSize: ty.label.size, lineHeight: ty.label.lineHeight, fontWeight: '500', textAlign: 'center' }) as const;
  const small = { minHeight: size.target, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space[3] } as const;

  const saved = p.status === 'offline_saved' || p.status === 'unchecked';
  const card = p.status === 'online' || saved ? p.card : null;
  const who = card?.contact ?? { name: '', relationship: '', phone: '' };
  const phone = who.phone;
  const said = (label: string, value: string) => t('common.labelValue', { label, value });
  const url = phone ? callUrl(phone) : null;
  const showCall = !!card && !!url && p.canDial;
  // one condition for the button and for the words that name it
  const showEdit = p.canEdit && p.look === 'standard' && !!card;
  const one = (heading: string, id: string, value: string, big = false, sub = false) => (
    <View style={sub ? undefined : group}>
      <Text accessibilityRole={sub ? undefined : 'header'} style={label}>{heading}</Text>
      <Text testID={id} style={big && value !== '' ? { color: c.onSurface, fontSize: p.look === 'calm' ? typeCalm.value.size : type.value.size, lineHeight: p.look === 'calm' ? typeCalm.value.lineHeight : type.value.lineHeight, fontWeight: '700', marginBottom: space[2] } : body}>{value === '' ? notRecorded : value}</Text>
    </View>
  );
  const list = (heading: string, id: string, items: string[]) => (
    <View style={group}>
      <Text accessibilityRole="header" style={label}>{heading}</Text>
      {items.length === 0 ? <Text testID={id} style={body}>{notRecorded}</Text> : <View testID={id}>{items.map((x, n) => <Text key={`${n}-${x}`} style={body}>{x}</Text>)}</View>}
    </View>
  );
  // the prop `entry` is recorded on the root (how the card was reached; Back from a direct card returns to Home)
  // STORY-104: each section of the card is a group
  const group = { backgroundColor: c.surfaceContainer, borderRadius: radius.md, paddingHorizontal: space[4], paddingBottom: space[2], marginTop: space[4] } as const;
  const rootProps = { entry: p.entry } as Record<string, unknown>;

  return (
    <View testID="ec-card" {...rootProps} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingTop: space[6], paddingHorizontal: space[4] }}><BackButton testID="ec-back" onPress={p.onBack} /></View>
      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: showCall ? target + space[8] : space[4] }}>
        <Text testID="ec-title" accessibilityRole="header" maxFontSizeMultiplier={title.maxFontSizeMultiplier} style={{ color: c.onSurface, ...title.style, fontWeight: String(type.headline.weight) as '700' }}>{p.name || t('emergency.whoseTitle')}</Text>
        {p.age !== null ? <Text style={note}>{t('family.list.age', { age: p.age })}</Text> : null}
        {card && p.updatedAt ? <Text testID="ec-last-updated" style={note}>{t('emergency.lastUpdated', { date: formatDate(p.updatedAt) })}</Text> : null}
        {p.saveProblem && p.look === 'standard' ? <Text testID="ec-save-problem" accessibilityLiveRegion="polite" style={note}>{p.saveProblem === 'changed' ? (showEdit ? t('emergency.saveChangedOnCard') : t('emergency.saveChangedNoEdit')) : p.saveProblem === 'failed' ? (showEdit ? t('emergency.saveFailedOnCard') : t('emergency.saveFailedNoEdit')) : (showEdit ? t('emergency.saveUnsureOnCard') : t('emergency.saveUnsureNoEdit'))}</Text> : null}
        {p.status === 'online' && p.copyFailed ? (
          <View>
            <Text testID="ec-copy-failed" style={note}>{t('emergency.couldNotSave')}</Text>
            <Pressable testID="ec-copy-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onCopyRetry} style={small}><Text style={btnText(false)}>{t('common.tryAgain')}</Text></Pressable>
          </View>
        ) : null}
        {p.status === 'offline_saved' ? <Text testID="ec-offline-saved" accessibilityLiveRegion="polite" style={note}>{t('emergency.offlineBanner')}</Text> : null}
        {p.status === 'unchecked' ? <Text testID="ec-unchecked" accessibilityLiveRegion="polite" style={note}>{t('emergency.uncheckedSaved')}</Text> : null}
        {p.status === 'not_saved' ? (
          <View><Text testID="ec-not-saved" style={body}>{t('emergency.notSavedYet')}</Text><Text style={note}>{t('emergency.notSavedYetHelp')}</Text></View>
        ) : null}
        {p.status === 'damaged' ? (
          <View>
            <Text testID="ec-damaged" style={body}>{t('emergency.damaged')}</Text>
            <Pressable testID="ec-damaged-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onRetry} style={btn(true)}><Text style={btnText(true)}>{t('common.tryAgain')}</Text></Pressable>
          </View>
        ) : null}
        {p.status === 'loading' ? <Text accessibilityLiveRegion="polite" style={note}>{t('common.loading')}</Text> : null}
        {p.status === 'failed' ? (
          <View>
            <Text style={body}>{t('common.loadFailed')}</Text>
            <Pressable testID="ec-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onRetry} style={btn(true)}><Text style={btnText(true)}>{t('common.tryAgain')}</Text></Pressable>
          </View>
        ) : null}
        {(p.status === 'online' || saved) && !card ? <Text testID="ec-empty" style={body}>{p.look === 'calm' ? (p.ownerName ? t('emergency.emptyCalm', { name: p.ownerName }) : t('emergency.emptyCalmNoName')) : t('emergency.empty')}</Text> : null}
        {card ? (
          <View>
            {one(t('emergency.bloodGroup'), 'ec-blood-group', card.bloodGroup ?? '', true)}
            {list(t('emergency.allergies'), 'ec-allergies', card.allergies)}
            {list(t('emergency.conditions'), 'ec-conditions', card.conditions)}
            {list(t('emergency.medicines'), 'ec-medicines', card.medicines)}
            <View style={group}>
            <Text testID="ec-contact" accessibilityRole="header" style={label}>{t('emergency.contactHeading')}</Text>
            {/* "Ravi, son" and the number need no label to be understood, so TalkBack alone hears their labels; a part that is missing keeps its label above "Not recorded" */}
            {who.name || who.relationship ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {who.name ? <Text testID="ec-contact-name" accessibilityLabel={said(t('emergency.contactName'), who.name)} style={[body, { marginBottom: 0 }]}>{who.name}</Text> : null}
                {who.relationship ? <Text testID="ec-contact-relationship" accessibilityLabel={said(t('emergency.relationship'), who.relationship)} style={[body, { marginBottom: 0 }]}>{who.name ? `, ${who.relationship}` : who.relationship}</Text> : null}
              </View>
            ) : null}
            {who.name ? null : one(t('emergency.contactName'), 'ec-contact-name', '', false, true)}
            {who.relationship ? null : one(t('emergency.relationship'), 'ec-contact-relationship', '', false, true)}
            {who.phone ? <Text testID="ec-contact-phone" accessibilityLabel={said(t('emergency.phone'), who.phone)} style={body}>{who.phone}</Text> : one(t('emergency.phone'), 'ec-contact-phone', '', false, true)}
            {phone && !p.canDial ? <Text testID="ec-no-dialler" style={body}>{t('emergency.noDialler', { number: phone })}</Text> : null}
            </View>
          </View>
        ) : null}
        {p.canEdit && p.look === 'standard' && p.status === 'online' && !card ? <Pressable testID="ec-add" accessibilityRole="button" accessibilityLabel={t('emergency.addCard')} onPress={p.onEdit} style={btn(true)}><Text style={btnText(true)}>{t('emergency.addCard')}</Text></Pressable> : null}
        {showEdit ? <Pressable testID="ec-edit" accessibilityRole="button" accessibilityLabel={t('emergency.edit')} onPress={p.onEdit} style={btn(false)}><Text style={btnText(false)}><Text importantForAccessibility="no">{PENCIL}</Text>{t('emergency.editShort')}</Text></Pressable> : null}
        {p.status === 'unchecked' ? <Pressable testID="ec-retry" accessibilityRole="button" accessibilityLabel={t('common.tryAgain')} onPress={p.onRetry} style={btn(false)}><Text style={btnText(false)}>{t('common.tryAgain')}</Text></Pressable> : null}
        <DisclaimerFooter mode={p.look} />
      </ScrollView>
      {showCall && card && url ? (
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[4], backgroundColor: c.surface }}>
          <Pressable
            testID="ec-call" accessibilityRole="button" onPress={() => p.onCall(url)}
            accessibilityLabel={card.contact.relationship ? t('emergency.callLabel', { name: card.contact.name, relationship: card.contact.relationship }) : t('emergency.call', { name: card.contact.name })}
            style={btn(true)}
          ><Text style={btnText(true)}>{t('emergency.call', { name: card.contact.name })}</Text></Pressable>
        </View>
      ) : null}
    </View>
  );
}
