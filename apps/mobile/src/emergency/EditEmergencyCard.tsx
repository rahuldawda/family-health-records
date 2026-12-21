import { useState } from 'react';
import { Pressable, Text, TextInput, useColorScheme, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BLOOD_GROUPS, emptyCard, type EmergencyCardErrors, type EmergencyCardInput } from '@fhr/core';
import { color, radius, size, space, type } from '@fhr/ui';

/** The server's limits (security review of S5-B2): names and relationships 100 characters, a phone 20, 30 items to a list, each 200 characters. */
export const EC_LIMITS = { text: 100, phone: 20, items: 30, item: 200 } as const;

export interface EditEmergencyCardProps {
  /** The saved card, or null when there is none. */
  card: EmergencyCardInput | null;
  /** Owner, caregiver, or a member on their own card. Anyone else gets the read-only card and no control. */
  canEdit: boolean;
  editing: boolean;
  /** What is typed so far; falls back to the saved card. */
  draft?: EmergencyCardInput;
  online: boolean;
  status: 'idle' | 'saving' | 'failed';
  errors?: EmergencyCardErrors;
  onAdd: () => void;
  onEdit: () => void;
  onChange: (draft: EmergencyCardInput) => void;
  onSave: () => void;
  onCancel: () => void;
}

type ListKey = 'allergies' | 'conditions' | 'medicines';

/** The emergency card (STORY-050): read-only for everyone, with an edit form (EC-3, a Standard screen: 56 dp main controls, 48 dp at least) for those who may edit. An empty field says "Not recorded". */
export function EditEmergencyCard(p: EditEmergencyCardProps) {
  const { t } = useTranslation();
  const c = color[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const [typing, setTyping] = useState<Record<ListKey, string>>({ allergies: '', conditions: '', medicines: '' });
  const [undo, setUndo] = useState<{ key: ListKey; at: number; item: string } | null>(null);
  const notRecorded = t('emergency.notRecorded');
  const KINDS = [
    { key: 'allergies', kind: 'allergy', heading: t('emergency.allergies'), add: t('emergency.addAllergy'), fresh: t('emergency.newAllergy') },
    { key: 'conditions', kind: 'condition', heading: t('emergency.conditions'), add: t('emergency.addCondition'), fresh: t('emergency.newCondition') },
    { key: 'medicines', kind: 'medicine', heading: t('emergency.medicines'), add: t('emergency.addMedicine'), fresh: t('emergency.newMedicine') },
  ] as const;
  const body = { color: c.onSurface, fontSize: type.body.size, lineHeight: type.body.lineHeight, marginBottom: space[2] } as const;
  const label = { color: c.onSurface, fontSize: type.label.size, lineHeight: type.label.lineHeight, fontWeight: '500', marginTop: space[4], marginBottom: space[1] } as const;
  const note = { color: c.onSurfaceVariant, fontSize: type.body.size, lineHeight: type.body.lineHeight, marginBottom: space[2] } as const;
  const err = { color: c.error, fontSize: type.body.size, lineHeight: type.body.lineHeight, marginBottom: space[2] } as const;
  const button = (primary: boolean) => ({ minHeight: size.targetMain, justifyContent: 'center', alignItems: 'center', borderRadius: radius.full, borderWidth: 2, borderColor: c.primary, backgroundColor: primary ? c.primary : 'transparent', paddingHorizontal: space[5], marginTop: space[3] }) as const;
  const buttonText = (primary: boolean) => ({ color: primary ? c.onPrimary : c.primary, fontSize: type.label.size, lineHeight: type.label.lineHeight, fontWeight: '500', textAlign: 'center' }) as const;
  const input = { minHeight: size.targetMain, fontSize: type.body.size, color: c.onSurface, borderWidth: 2, borderColor: c.outline, borderRadius: radius.sm, paddingHorizontal: space[3] } as const;
  const small = { minHeight: size.target, justifyContent: 'center', paddingHorizontal: space[3] } as const;

  if (p.editing && p.canEdit) {
    const d = p.draft ?? p.card ?? emptyCard();
    const saving = p.status === 'saving';
    const saveOff = !p.online || saving;
    const set = (patch: Partial<EmergencyCardInput>) => p.onChange({ ...d, ...patch });
    const setContact = (patch: Partial<EmergencyCardInput['contact']>) => p.onChange({ ...d, contact: { ...d.contact, ...patch } });
    const asked = d.contact.name.trim() === '' ? t('emergency.toldQuestionNobody') : t('emergency.toldQuestion', { name: d.contact.name.trim() });
    const invalid = p.errors?.phone ? ({ 'aria-invalid': true } as object) : {};
    return (
      <View testID="ec-form">
        <Text accessibilityRole="header" style={label}>{t('emergency.bloodGroup')}</Text>
        {p.errors?.bloodGroup ? <Text testID="ec-error-blood-group" style={err}>{t('emergency.errorBloodGroup')}</Text> : null}
        {BLOOD_GROUPS.map((g) => {
          const on = d.bloodGroup === g;
          return (
            <Pressable key={g} testID={`ec-bg-option-${g}`} accessibilityRole="radio" accessibilityLabel={t('emergency.bloodGroupOption', { value: g })} accessibilityState={{ selected: on }} onPress={() => set({ bloodGroup: on ? null : g })}
              style={{ minHeight: size.target, justifyContent: 'center', paddingHorizontal: space[4], marginBottom: space[1], borderWidth: 2, borderRadius: radius.md, borderColor: on ? c.primary : c.outlineVariant, backgroundColor: on ? c.primaryContainer : 'transparent' }}>
              <Text style={body}>{g}</Text>
            </Pressable>
          );
        })}
        {KINDS.map((k) => (
          <View key={k.key}>
            <Text accessibilityRole="header" style={label}>{k.heading}</Text>
            {k.kind === 'medicine' ? <Text style={note}>{t('emergency.medicineHint')}</Text> : null}
            {d[k.key].map((item, n) => (
              <View key={`${n}-${item}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[body, { flex: 1 }]}>{item}</Text>
                <Pressable testID={`ec-remove-${k.kind}-${n}`} accessibilityRole="button" accessibilityLabel={t('emergency.removeItem', { item })} style={small}
                  onPress={() => { set({ [k.key]: d[k.key].filter((_, i) => i !== n) }); setUndo({ key: k.key, at: n, item }); }}>
                  <Text style={buttonText(false)}>{t('emergency.remove')}</Text>
                </Pressable>
              </View>
            ))}
            <TextInput testID={`ec-input-${k.kind}`} maxLength={EC_LIMITS.item} accessibilityLabel={k.fresh} value={typing[k.key]} onChangeText={(v) => setTyping({ ...typing, [k.key]: v })} style={input} />
            {d[k.key].length >= EC_LIMITS.items ? <Text testID={`ec-full-${k.kind}`} accessibilityLiveRegion="polite" style={note}>{t('emergency.listFull', { count: EC_LIMITS.items })}</Text> : null}
            <Pressable testID={`ec-add-${k.kind}`} accessibilityRole="button" accessibilityLabel={k.add} accessibilityState={{ disabled: d[k.key].length >= EC_LIMITS.items }} disabled={d[k.key].length >= EC_LIMITS.items} style={button(false)}
              onPress={() => { const v = typing[k.key].trim(); if (v === '') return; set({ [k.key]: [...d[k.key], v] }); setTyping({ ...typing, [k.key]: '' }); }}>
              <Text style={buttonText(false)}>{k.add}</Text>
            </Pressable>
          </View>
        ))}
        {undo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text testID="ec-undo" accessibilityLiveRegion="polite" style={[note, { flex: 1 }]}>{t('emergency.removed', { item: undo.item })}</Text>
            <Pressable testID="ec-undo-button" accessibilityRole="button" accessibilityLabel={t('common.undo')} style={small}
              onPress={() => { const list = [...d[undo.key]]; list.splice(Math.min(undo.at, list.length), 0, undo.item); set({ [undo.key]: list }); setUndo(null); }}>
              <Text style={buttonText(false)}>{t('common.undo')}</Text>
            </Pressable>
          </View>
        ) : null}
        <Text accessibilityRole="header" style={label}>{t('emergency.contactLabel')}</Text>
        <Text style={label}>{t('emergency.contactName')}</Text>
        <TextInput testID="ec-input-contact-name" maxLength={EC_LIMITS.text} accessibilityLabel={t('emergency.contactName')} autoComplete="off" value={d.contact.name} onChangeText={(v) => setContact({ name: v })} style={input} />
        <Text style={label}>{t('emergency.relationship')}</Text>
        <TextInput testID="ec-input-contact-relationship" maxLength={EC_LIMITS.text} accessibilityLabel={t('emergency.relationship')} autoComplete="off" value={d.contact.relationship} onChangeText={(v) => setContact({ relationship: v })} style={input} />
        <Text style={label}>{t('emergency.phone')}</Text>
        <TextInput testID="ec-input-contact-phone" maxLength={EC_LIMITS.phone} accessibilityLabel={t('emergency.phone')} keyboardType="phone-pad" autoComplete="off" value={d.contact.phone} onChangeText={(v) => setContact({ phone: v })} style={[input, p.errors?.phone ? { borderColor: c.error } : null]} {...invalid} />
        {p.errors?.phone ? <Text testID="ec-error-phone" accessibilityRole="alert" style={err}>{t('emergency.errorPhone')}</Text> : null}
        <Text style={label}>{asked}</Text>
        <Pressable testID="ec-told" accessibilityRole="checkbox" accessibilityLabel={t('emergency.told')} accessibilityState={{ checked: d.contact.told }} onPress={() => setContact({ told: !d.contact.told })}
          style={{ minHeight: size.targetMain, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], borderWidth: 2, borderRadius: radius.md, borderColor: d.contact.told ? c.primary : c.outlineVariant }}>
          <View importantForAccessibility="no" style={{ width: 28, height: 28, marginRight: space[3], borderWidth: 2, borderRadius: radius.xs, borderColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
            {d.contact.told ? <Text style={{ color: c.primary, fontSize: type.label.size, fontWeight: '700' }}>{t('common.iconTick')}</Text> : null}
          </View>
          <Text style={body}>{t('emergency.told')}</Text>
        </Pressable>
        {p.errors?.contact ? <Text testID="ec-error-contact" accessibilityRole="alert" style={err}>{t('emergency.errorContact')}</Text> : null}
        <Text style={note}>{t('emergency.c7Visible')}</Text>
        <Text style={note}>{t('emergency.c7Removal')}</Text>
        {!p.online ? <Text testID="ec-offline" accessibilityLiveRegion="polite" style={note}>{t('emergency.offline')}</Text> : null}
        {p.status === 'failed' ? <Text testID="ec-save-failed" accessibilityRole="alert" style={err}>{t('emergency.saveFailed')}</Text> : null}
        <Pressable testID="ec-save" accessibilityRole="button" accessibilityLabel={saving ? t('emergency.saving') : t('emergency.save')} accessibilityState={{ disabled: saveOff, busy: saving }} disabled={saveOff} onPress={p.onSave} style={[button(true), saveOff ? { opacity: 0.7 } : null]}>
          <Text style={buttonText(true)}>{saving ? t('emergency.saving') : t('emergency.save')}</Text>
        </Pressable>
        <Pressable testID="ec-cancel" accessibilityRole="button" accessibilityLabel={t('common.cancel')} onPress={p.onCancel} style={button(false)}>
          <Text style={buttonText(false)}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!p.card) {
    return (
      <View>
        <Text testID="ec-empty" style={body}>{t('emergency.empty')}</Text>
        {p.canEdit ? <Pressable testID="ec-add" accessibilityRole="button" accessibilityLabel={t('emergency.add')} onPress={p.onAdd} style={button(true)}><Text style={buttonText(true)}>{t('emergency.add')}</Text></Pressable> : null}
      </View>
    );
  }
  const card = p.card;
  const one = (heading: string, id: string, value: string) => (
    <View><Text style={label}>{heading}</Text><Text testID={id} style={body}>{value === '' ? notRecorded : value}</Text></View>
  );
  const list = (key: ListKey, heading: string, id: string) => (
    <View>
      <Text style={label}>{heading}</Text>
      {card[key].length === 0 ? <Text testID={id} style={body}>{notRecorded}</Text> : <View testID={id}>{card[key].map((x, n) => <Text key={`${n}-${x}`} style={body}>{x}</Text>)}</View>}
    </View>
  );
  return (
    <View>
      {one(t('emergency.bloodGroup'), 'ec-blood-group', card.bloodGroup ?? '')}
      {list('allergies', t('emergency.allergies'), 'ec-allergies')}
      {list('conditions', t('emergency.conditions'), 'ec-conditions')}
      {list('medicines', t('emergency.medicines'), 'ec-medicines')}
      <Text testID="ec-contact" accessibilityRole="header" style={label}>{t('emergency.contactLabel')}</Text>
      {one(t('emergency.contactName'), 'ec-contact-name', card.contact.name)}
      {one(t('emergency.relationship'), 'ec-contact-relationship', card.contact.relationship)}
      {one(t('emergency.phone'), 'ec-contact-phone', card.contact.phone)}
      {p.canEdit ? <Pressable testID="ec-edit" accessibilityRole="button" accessibilityLabel={t('emergency.edit')} onPress={p.onEdit} style={button(false)}><Text style={buttonText(false)}>{t('emergency.edit')}</Text></Pressable> : null}
    </View>
  );
}
