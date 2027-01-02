import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { BLOOD_GROUPS, LIST_MAX_ITEMS, addTyped, emptyCard, foldTyped, whySaveStopped, type SaveStop, type EmergencyCardErrors, type CardField, type EmergencyCardInput, type ListKey, type Typed } from '@fhr/core';
import { disabledBox, lineBox } from '../disabled-look.ts';
import { size, space } from '@fhr/ui';
import { useColors } from '../appearance.tsx';
import { notePress, stillPress, swiped } from '../still-press.ts';
import { ScrollOverField } from '../scroll-over-field.ts';
import { RoomyText } from '../text-scale.tsx';
import { regularSizes, useRadius } from '../regular-sizes.tsx';
import { useLook } from '../look.ts';
import { fieldLabel, flatRow } from '../look-forms.ts';

/** The server's limits (security review of S5-B2): names and relationships 100 characters, a phone 20, 30 items to a list, each 200 characters. */
export const EC_LIMITS = { text: 100, phone: 20, items: LIST_MAX_ITEMS, item: 200 } as const;

export interface EditEmergencyCardProps {
  /** Shown to a person in Calm: the form has no Calm design, and keeps the sizes it had for them (STORY-129). */
  calm?: boolean;
  /** The saved card, or null when there is none. */
  card: EmergencyCardInput | null;
  /** Owner, caregiver, or a member on their own card. Anyone else gets the read-only card and no control. */
  canEdit: boolean;
  editing: boolean;
  /** What is typed so far; falls back to the saved card. */
  draft?: EmergencyCardInput;
  online: boolean;
  /** `unsure`: the save got no answer and the card could not be read back. */
  status: 'idle' | 'saving' | 'failed' | 'unsure';
  errors?: EmergencyCardErrors;
  /** The card was changed after the draft began: the notice and its choices stand at the top, and there is no ordinary Save. `card` is the newer card; `conflicts` the parts both changed. */
  changed?: { card: EmergencyCardInput | null; conflicts: CardField[] };
  onSeeNew?: () => void;
  onDiscardTyped?: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onChange: (draft: EmergencyCardInput) => void;
  /** Text in the list boxes that is not added yet, kept by the host with the draft. */
  typing?: Typed;
  onTyping?: (typing: Typed) => void;
  /** Gets the card to save: the draft with anything typed in a list box and not yet added already added, so nothing typed is lost. */
  onSave: (card: EmergencyCardInput) => void;
  onCancel: () => void;
  /** Asks the host to scroll its form so that these show: a field with its label and message, or one message (EMERGENCY-FORM-END section 1). */
  onShow?: (parts: ShowParts) => void;
}

export type FieldNode = ComponentRef<typeof View>;
export interface ShowParts { from?: FieldNode | undefined; field: FieldNode; to?: FieldNode | undefined }

/** For each reason: the field (or the failure message), its label, its error on the screen, and the words TalkBack hears for a check. */
const REASONS: Record<SaveStop, { field: string; label?: string; message?: string; say?: 'blood' | 'full' | 'phone' | 'contact' }> = {
  bloodGroup: { field: 'ec-bg-none', label: 'ec-label-blood-group', message: 'ec-error-blood-group', say: 'blood' },
  allergies: { field: 'ec-input-allergy', label: 'ec-label-allergy', message: 'ec-full-allergy', say: 'full' },
  conditions: { field: 'ec-input-condition', label: 'ec-label-condition', message: 'ec-full-condition', say: 'full' },
  medicines: { field: 'ec-input-medicine', label: 'ec-label-medicine', message: 'ec-full-medicine', say: 'full' },
  phone: { field: 'ec-input-contact-phone', label: 'ec-label-phone', message: 'ec-error-phone', say: 'phone' },
  contact: { field: 'ec-told', label: 'ec-label-told', message: 'ec-error-contact', say: 'contact' },
  failed: { field: 'ec-save-failed' },
  unsure: { field: 'ec-save-unsure' },
};


/** TalkBack goes to the notice's title when it appears. One function for every render, so React calls it only when the title is first drawn. */
const focusTitle = (node: ComponentRef<typeof View> | null): void => { if (node) AccessibilityInfo?.sendAccessibilityEvent?.(node, 'focus'); };

/** The emergency card (STORY-050): read-only for everyone, with an edit form (EC-3, a Standard screen, 48 dp at least) for those who may edit. An empty field says "Not recorded". */
export function EditEmergencyCard(p: EditEmergencyCardProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const [typing, setTypingState] = useState<Typed>(p.typing ?? { allergies: '', conditions: '', medicines: '' });
  const setTyping = (next: Typed) => { setTypingState(next); p.onTyping?.(next); };
  const [fullKey, setFullKey] = useState<ListKey | null>(null);
  const [undo, setUndo] = useState<{ key: ListKey; at: number; item: string } | null>(null);
  // the views a stopped Save can take the person to, by test id; `ref(id)` is one function for every render
  const [{ nodes, ref }] = useState(() => {
    const nodes: Record<string, FieldNode | null> = {};
    const refs: Record<string, (node: unknown) => void> = {};
    return { nodes, ref: (id: string) => (refs[id] ??= (node) => { nodes[id] = node as FieldNode | null; }) };
  });
  const [setTitle] = useState(() => (node: FieldNode | null): void => { nodes['title'] = node; focusTitle(node); });
  // one more for every press of a Save button, so a press with the same problem goes to it again
  const [press, setPress] = useState(0);
  /** The press whose outcome is not shown yet, and the list box that stopped it. */
  const pressed = useRef<{ stuck: ListKey | null } | null>(null);
  /** Scrolls to the view and takes TalkBack to it. The keyboard is not opened. */
  const goTo = (field: string, label?: string, message?: string, words?: string) => {
    const node = nodes[field];
    if (!node) return;
    p.onShow?.({ from: (label && nodes[label]) || undefined, field: node, to: (message && nodes[message]) || undefined });
    AccessibilityInfo?.sendAccessibilityEvent?.(node, 'focus');
    if (words) AccessibilityInfo?.announceForAccessibility?.(words);
  };
  // A Save that did not save takes the person to the reason (EMERGENCY-FORM-END section 1).
  useEffect(() => {
    const was = pressed.current;
    if (!was || p.status === 'saving') return;
    const why = whySaveStopped(was.stuck, p.errors, p.status);
    if (why) {
      pressed.current = null;
      const to = REASONS[why];
      const words = { blood: t('emergency.errorBloodGroup'), full: t('emergency.listFull', { count: EC_LIMITS.items }), phone: t('emergency.errorPhone'), contact: t('emergency.errorContact') };
      goTo(to.field, to.label, to.message, to.say ? words[to.say] : undefined);
    } else if (p.changed) pressed.current = null; // the card changed again: the notice takes the person to itself
  }, [press, p.status, p.errors, p.changed]); // eslint-disable-line react-hooks/exhaustive-deps
  const notRecorded = t('emergency.notRecorded');
  const KINDS = [
    { key: 'allergies', kind: 'allergy', heading: t('emergency.allergies'), add: t('emergency.addAllergy') },
    { key: 'conditions', kind: 'condition', heading: t('emergency.conditions'), add: t('emergency.addCondition') },
    { key: 'medicines', kind: 'medicine', heading: t('emergency.medicines'), add: t('emergency.addMedicine') },
  ] as const;
  const reg = regularSizes(p.calm === true);
  const look = useLook() && p.calm !== true;
  const body = { color: c.onSurface, fontSize: reg.type.body.size, lineHeight: reg.type.body.lineHeight, marginBottom: space[2] } as const;
  const label = { color: c.onSurface, fontSize: reg.type.label.size, lineHeight: reg.type.label.lineHeight, fontWeight: '500', marginTop: look ? reg.gap.section : space[4], marginBottom: look ? space[2] : space[1] } as const;
  const note = { color: c.onSurfaceVariant, fontSize: reg.type.body.size, lineHeight: reg.type.body.lineHeight, marginBottom: space[2] } as const;
  const err = { color: c.error, fontSize: reg.type.body.size, lineHeight: reg.type.body.lineHeight, marginBottom: space[2] } as const;
  const button = (primary: boolean) => ({ minHeight: reg.main, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: look ? 0 : 1.5, borderColor: primary ? c.primary : c.outline, backgroundColor: primary ? c.accent : 'transparent', paddingHorizontal: look ? space[4] : space[5], marginTop: space[3], ...(look && !primary ? lineBox(c) : null) }) as const;
  const buttonText = (primary: boolean) => ({ color: primary ? c.onAccent : c.primary, fontSize: reg.type.label.size, lineHeight: reg.type.label.lineHeight, fontWeight: '500', textAlign: 'center' }) as const;
  const input = { minHeight: reg.main, fontSize: reg.type.body.size, color: c.onSurface, borderWidth: 1, borderColor: c.outline, borderRadius: radius.lg, backgroundColor: c.surfaceContainer, paddingHorizontal: space[3] } as const;
  // at the page's edge in the look: no room of its own at the right
  const small = { minHeight: size.target, justifyContent: 'center', ...(look ? { paddingLeft: space[3] } : { paddingHorizontal: space[3] }) } as const;

  if (p.editing && p.canEdit) {
    const d = p.draft ?? p.card ?? emptyCard();
    const saving = p.status === 'saving';
    const saveOff = !p.online || saving;
    const set = (patch: Partial<EmergencyCardInput>) => p.onChange({ ...d, ...patch });
    const setContact = (patch: Partial<EmergencyCardInput['contact']>) => p.onChange({ ...d, contact: { ...d.contact, ...patch } });
    const asked = d.contact.name.trim() === '' ? t('emergency.toldQuestionNobody') : t('emergency.toldQuestion', { name: d.contact.name.trim() });
    const add = (key: ListKey) => {
      const r = addTyped(d, key, typing[key]);
      if (r.full) { setFullKey(key); return; }
      if (r.added) { p.onChange(r.draft); setTyping({ ...typing, [key]: '' }); setFullKey(null); }
    };
    // Save adds what is typed first; if a list is full the text stays in its box, the list says why, and nothing is saved.
    const save = () => {
      if (saveOff) return;
      const r = foldTyped(d, typing);
      pressed.current = { stuck: r.stuck[0] ?? null };
      setPress((n) => n + 1);
      if (r.stuck.length > 0) { setFullKey(r.stuck[0]!); return; }
      setTyping(r.left); p.onChange(r.draft); p.onSave(r.draft);
    };
    /** The card as it is now changed: what it says is said before the button that writes over any of it. */
    const notice = ({ card: now, conflicts }: NonNullable<EditEmergencyCardProps['changed']>) => {
      const newer = now ?? emptyCard();
      const both = conflicts.length > 0;
      const names: Record<CardField, string> = { bloodGroup: t('emergency.bloodGroup'), allergies: t('emergency.allergies'), conditions: t('emergency.conditions'), medicines: t('emergency.medicines'), contact: t('emergency.changedContact') };
      const lines = (f: CardField): string[] => (f === 'bloodGroup' ? [newer.bloodGroup ?? ''] : f === 'contact' ? [newer.contact.name, newer.contact.relationship, newer.contact.phone] : newer[f]).filter((x) => x !== '');
      const flat = { marginTop: 0 } as const;
      const text = [body, { marginBottom: 0 }];
      const failure = (
        <>
          {p.status === 'failed' ? <Text testID="ec-save-failed" ref={ref('ec-save-failed')} accessibilityRole="alert" style={[err, { marginBottom: 0 }]}>{t('emergency.saveFailedNoEdit')}</Text> : null}
          {p.status === 'unsure' ? <Text testID="ec-save-unsure" ref={ref('ec-save-unsure')} accessibilityLiveRegion="polite" style={text}>{t('emergency.saveUnsureNoEdit')}</Text> : null}
          {!p.online ? <Text testID="ec-offline" accessibilityLiveRegion="polite" style={[note, { marginBottom: 0 }]}>{t('emergency.offline')}</Text> : null}
        </>
      );
      const see = (primary: boolean) => (
        <Pressable testID="ec-see-new" accessibilityRole="button" accessibilityLabel={t('emergency.changedSee')} onPress={p.onSeeNew} style={[button(primary), flat]}>
          <Text style={buttonText(primary)}>{t('emergency.changedSee')}</Text>
        </Pressable>
      );
      const discard = (
        <Pressable testID="ec-discard" accessibilityRole="button" accessibilityLabel={t('emergency.changedDiscard')} {...stillPress(p.onDiscardTyped)} style={[button(false), flat]}>
          <Text style={buttonText(false)}>{t('emergency.changedDiscard')}</Text>
        </Pressable>
      );
      const saveWith = (testID: string, words: string, primary: boolean, warned: boolean) => {
        const ink = saveOff ? c.onSurfaceVariant : warned ? c.error : primary ? c.onAccent : c.primary;
        return (
          <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={saving ? t('emergency.saving') : words} accessibilityState={{ disabled: saveOff, busy: saving }} disabled={saveOff} onPressIn={notePress} onPress={(e) => { if (!swiped(e)) save(); }}
            style={[button(primary), flat, { flexDirection: 'row' }, warned ? { borderColor: c.error } : null, saveOff ? disabledBox(c, primary) : null]}>
            {warned && !saving ? <Text importantForAccessibility="no" accessibilityElementsHidden style={[buttonText(false), { color: ink, marginRight: space[2] }]}>{t('common.iconError')}</Text> : null}
            <Text style={[buttonText(primary), { color: ink, flexShrink: 1 }]}>{saving ? t('emergency.saving') : words}</Text>
          </Pressable>
        );
      };
      return (
        <View testID="ec-changed" style={{ gap: space[4], marginTop: space[4] }}>
          {/* drawn again for another newer card, so TalkBack is taken to it again */}
          <View key={JSON.stringify(newer)} ref={setTitle} accessible accessibilityRole="header" accessibilityLiveRegion="polite"><Text style={{ color: c.onSurface, fontSize: reg.type.title.size, lineHeight: reg.type.title.lineHeight, fontWeight: '500' }}>{t('emergency.changedTitle')}</Text></View>
          <Text style={text}>{t('emergency.changedBody')}</Text>
          {both ? (
            <>
              {see(true)}
              {discard}
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Text importantForAccessibility="no" accessibilityElementsHidden style={[text, { color: c.error }]}>{t('common.iconError')}</Text>
                <Text style={[text, { flex: 1 }]}>{t('emergency.changedBothWarn')}</Text>
              </View>
              {conflicts.map((f) => (
                <View key={f} testID={`ec-changed-${f}`} style={{ backgroundColor: c.surfaceContainer, borderRadius: radius.md, padding: space[4], marginHorizontal: space[1] - space[4] }}>
                  <Text accessibilityRole="header" style={[label, { marginTop: 0 }]}>{t('emergency.changedNowField', { field: names[f] })}</Text>
                  {(lines(f).length > 0 ? lines(f) : [notRecorded]).map((x, n) => <Text key={`${n}-${x}`} style={text}>{x}</Text>)}
                </View>
              ))}
              {failure}
              {saveWith('ec-save-over', t('emergency.changedReplace'), false, true)}
            </>
          ) : (
            <>
              {failure}
              <Text style={text}>{t('emergency.changedKeepWarn')}</Text>
              {saveWith('ec-save-mine', t('emergency.changedSave'), true, false)}
              {see(false)}
              {discard}
            </>
          )}
        </View>
      );
    };
    const invalid = p.errors?.phone ? ({ 'aria-invalid': true } as object) : {};
    return (
      <View testID="ec-form">
        {p.changed ? notice(p.changed) : null}
        <Text testID="ec-label-blood-group" ref={ref('ec-label-blood-group')} accessibilityRole="header" style={label}>{t('emergency.bloodGroup')}</Text>
        {p.errors?.bloodGroup ? <Text testID="ec-error-blood-group" ref={ref('ec-error-blood-group')} style={err}>{t('emergency.errorBloodGroup')}</Text> : null}
        <View style={look ? { flexDirection: 'row', flexWrap: 'wrap' } : null}>
        {[null, ...BLOOD_GROUPS].map((g) => {
          const on = d.bloodGroup === g;
          return (
            <Pressable key={g ?? 'none'} testID={g === null ? 'ec-bg-none' : `ec-bg-option-${g}`} ref={g === null ? ref('ec-bg-none') : undefined} accessibilityRole="radio" accessibilityLabel={g === null ? `${notRecorded}` : t('emergency.bloodGroupOption', { value: g })} accessibilityState={{ selected: on }} {...stillPress(() => set({ bloodGroup: g }))}
              style={{ minHeight: size.target, justifyContent: 'center', paddingHorizontal: space[4], marginBottom: space[1], borderWidth: 2, borderRadius: radius.md, borderColor: on ? c.primary : c.outlineVariant, backgroundColor: on ? c.primaryContainer : 'transparent', ...(look ? { ...flatRow, width: g === null || g.length > 3 ? '100%' : '50%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' } : null) }}>
              {look ? <View importantForAccessibility="no" style={{ width: 20, height: 20, marginRight: space[3], borderRadius: 10, borderWidth: on ? 6 : 1, borderColor: on ? c.accent : c.edge, backgroundColor: on ? c.onAccent : 'transparent' }} /> : null}
              <Text style={look ? { ...body, marginBottom: 0 } : body}>{g ?? notRecorded}</Text>
            </Pressable>
          );
        })}
        </View>
        {KINDS.map((k) => {
          const full = d[k.key].length >= EC_LIMITS.items;
          return (
            <View key={k.key}>
              <Text testID={`ec-label-${k.kind}`} ref={ref(`ec-label-${k.kind}`)} accessibilityRole="header" style={label}>{k.heading}</Text>
              {d[k.key].map((item, n) => (
                // at large text "Remove" stands under its item; the line keeps it from looking like the next one's
                <View key={`${n}-${item}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', ...(look ? { minHeight: size.target } : null), ...(n > 0 ? { borderTopWidth: 1, borderTopColor: c.outlineVariant, paddingTop: look ? 0 : space[2] } : null) }}>
                  <RoomyText points={reg.type.body.size * 8} style={look ? { ...body, marginBottom: 0 } : body}>{item}</RoomyText>
                  <Pressable testID={`ec-remove-${k.kind}-${n}`} accessibilityRole="button" accessibilityLabel={t('emergency.removeItem', { item })} style={small}
                    {...stillPress(() => { set({ [k.key]: d[k.key].filter((_, i) => i !== n) }); setUndo({ key: k.key, at: n, item }); })}>
                    <Text style={buttonText(false)}>{t('emergency.remove')}</Text>
                  </Pressable>
                </View>
              ))}
              {undo && undo.key === k.key ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
                  <RoomyText points={reg.type.body.size * 8} testID={`ec-undo-${k.kind}`} accessibilityLiveRegion="polite" style={note}>{t('emergency.removed', { item: undo.item })}</RoomyText>
                  <Pressable testID={`ec-undo-button-${k.kind}`} accessibilityRole="button" accessibilityLabel={t('common.undo')} style={small}
                    {...stillPress(() => { const list = [...d[k.key]]; list.splice(Math.min(undo.at, list.length), 0, undo.item); set({ [k.key]: list }); setUndo(null); })}>
                    <Text style={buttonText(false)}>{t('common.undo')}</Text>
                  </Pressable>
                </View>
              ) : null}
              {look && (d[k.key].length > 0 || undo?.key === k.key) ? <View style={{ height: space[3] }} /> : null}
              <ScrollOverField>
                <TextInput testID={`ec-input-${k.kind}`} ref={ref(`ec-input-${k.kind}`)} maxLength={EC_LIMITS.item} accessibilityLabel={k.heading} autoComplete="off" returnKeyType="done" blurOnSubmit={false} value={typing[k.key]} onChangeText={(v) => setTyping({ ...typing, [k.key]: v })} onSubmitEditing={() => add(k.key)} style={input} />
              </ScrollOverField>
              {fullKey === k.key || full ? <Text testID={`ec-full-${k.kind}`} ref={ref(`ec-full-${k.kind}`)} accessibilityLiveRegion="polite" style={note}>{t('emergency.listFull', { count: EC_LIMITS.items })}</Text> : null}
              <Pressable testID={`ec-add-${k.kind}`} accessibilityRole="button" accessibilityLabel={k.add} accessibilityState={{ disabled: full }} disabled={full} style={[button(false), full ? disabledBox(c, false) : null]} onPress={() => add(k.key)}>
                <Text style={[buttonText(false), full ? { color: c.onSurfaceVariant } : null]}>{k.add}</Text>
              </Pressable>
            </View>
          );
        })}
        <Text accessibilityRole="header" style={label}>{t('emergency.contactLabel')}</Text>
        <Text style={look ? fieldLabel(c) : label}>{t('emergency.contactName')}</Text>
        <ScrollOverField>
          <TextInput testID="ec-input-contact-name" maxLength={EC_LIMITS.text} accessibilityLabel={t('emergency.contactName')} autoComplete="off" value={d.contact.name} onChangeText={(v) => setContact({ name: v })} style={input} />
        </ScrollOverField>
        <Text style={look ? fieldLabel(c) : label}>{t('emergency.relationship')}</Text>
        <ScrollOverField>
          <TextInput testID="ec-input-contact-relationship" maxLength={EC_LIMITS.text} accessibilityLabel={t('emergency.relationship')} autoComplete="off" value={d.contact.relationship} onChangeText={(v) => setContact({ relationship: v })} style={input} />
        </ScrollOverField>
        <Text testID="ec-label-phone" ref={ref('ec-label-phone')} style={look ? fieldLabel(c) : label}>{t('emergency.phone')}</Text>
        <ScrollOverField>
          <TextInput testID="ec-input-contact-phone" ref={ref('ec-input-contact-phone')} maxLength={EC_LIMITS.phone} accessibilityLabel={t('emergency.phone')} keyboardType="phone-pad" autoComplete="off" value={d.contact.phone} onChangeText={(v) => setContact({ phone: v })} style={[input, p.errors?.phone ? { borderColor: c.error } : null]} {...invalid} />
        </ScrollOverField>
        {p.errors?.phone ? <Text testID="ec-error-phone" ref={ref('ec-error-phone')} accessibilityRole="alert" style={err}>{t('emergency.errorPhone')}</Text> : null}
        <Text testID="ec-c7-body" style={look ? { ...body, marginTop: space[5] } : body}>{t('emergency.c7Body')}</Text>
        <Text testID="ec-label-told" ref={ref('ec-label-told')} style={label}>{asked}</Text>
        <Pressable testID="ec-told" ref={ref('ec-told')} accessibilityRole="checkbox" accessibilityLabel={t('emergency.told')} accessibilityState={{ checked: d.contact.told }} {...stillPress(() => setContact({ told: !d.contact.told }))}
          style={{ minHeight: reg.main, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], borderWidth: 2, borderRadius: radius.md, borderColor: d.contact.told ? c.primary : c.outlineVariant, ...(look ? flatRow : null) }}>
          <View importantForAccessibility="no" style={{ width: 28, height: 28, marginRight: space[3], borderWidth: 2, borderRadius: radius.xs, borderColor: c.primary, alignItems: 'center', justifyContent: 'center', ...(look ? { width: 20, height: 20, borderWidth: d.contact.told ? 0 : 1, borderColor: c.edge, backgroundColor: d.contact.told ? c.accent : 'transparent' } : null) }}>
            {d.contact.told ? <Text style={{ color: look ? c.onAccent : c.primary, fontSize: reg.type.label.size, fontWeight: '700' }}>{t('common.iconTick')}</Text> : null}
          </View>
          <Text style={{ ...body, flexShrink: 1, ...(look ? { marginBottom: 0 } : null) }}>{t('emergency.told')}</Text>
        </Pressable>
        {p.errors?.contact ? <Text testID="ec-error-contact" ref={ref('ec-error-contact')} accessibilityRole="alert" style={err}>{t('emergency.errorContact')}</Text> : null}
        <Text style={note}>{t('emergency.c7Visible')}</Text>
        <Text style={note}>{t('emergency.c7Removal')}</Text>
        {p.status === 'unsure' && !p.changed ? (
          // the plain notice: no error look (the kit's Banner colours, without bringing the kit into the card's own module graph)
          <View style={{ backgroundColor: look ? c.surfaceContainer : c.primaryContainer, borderRadius: look ? radius.control : radius.md, padding: space[3], paddingHorizontal: look ? space[4] : space[3], marginBottom: space[2] }}><Text testID="ec-save-unsure" ref={ref('ec-save-unsure')} accessibilityLiveRegion="polite" style={[body, { color: c.onPrimaryContainer, marginBottom: 0 }]}>{t('emergency.saveUnsure')}</Text></View>
        ) : null}
        {!p.online && !p.changed ? <Text testID="ec-offline" accessibilityLiveRegion="polite" style={note}>{t('emergency.offline')}</Text> : null}
        {p.status === 'failed' && !p.changed ? <Text testID="ec-save-failed" ref={ref('ec-save-failed')} accessibilityRole="alert" style={err}>{t('emergency.saveFailed')}</Text> : null}
        {p.changed ? null : (
          <Pressable testID="ec-save" accessibilityRole="button" accessibilityLabel={saving ? t('emergency.saving') : t('emergency.save')} accessibilityState={{ disabled: saveOff, busy: saving }} disabled={saveOff} onPressIn={notePress} onPress={(e) => { if (!swiped(e)) save(); }} style={[button(true), saveOff ? disabledBox(c, true) : null]}>
            <Text style={[buttonText(true), saveOff ? { color: c.onSurfaceVariant } : null]}>{saving ? t('emergency.saving') : t('emergency.save')}</Text>
          </Pressable>
        )}
        {/* the end of the form under the notice: a way to the Save, never a replacing of someone else's words away from them (section 2) */}
        {p.changed && p.changed.conflicts.length === 0 ? (
          <View style={{ gap: space[4], marginTop: space[4] }}>
            <Text style={[body, { marginBottom: 0 }]}>{t('emergency.changedKeepWarn')}</Text>
            <Pressable testID="ec-save-end" accessibilityRole="button" accessibilityLabel={saving ? t('emergency.saving') : t('emergency.changedSave')} accessibilityState={{ disabled: saveOff, busy: saving }} disabled={saveOff} onPressIn={notePress} onPress={(e) => { if (!swiped(e)) save(); }} style={[button(false), { marginTop: 0 }, saveOff ? disabledBox(c, false) : null]}>
              <Text style={[buttonText(false), saveOff ? { color: c.onSurfaceVariant } : null]}>{saving ? t('emergency.saving') : t('emergency.changedSave')}</Text>
            </Pressable>
            {!p.online ? <Text testID="ec-offline-end" style={[note, { marginBottom: 0 }]}>{t('emergency.offline')}</Text> : null}
          </View>
        ) : null}
        {p.changed && p.changed.conflicts.length > 0 ? (
          <Pressable testID="ec-to-choices" accessibilityRole="button" accessibilityLabel={t('emergency.toChoices')} onPress={() => goTo('title')} style={button(false)}>
            <Text style={buttonText(false)}>{t('emergency.toChoices')}</Text>
          </Pressable>
        ) : null}
        <Pressable testID="ec-cancel" accessibilityRole="button" accessibilityLabel={t('common.cancel')} {...stillPress(p.onCancel)} style={button(false)}>
          <Text style={buttonText(false)}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!p.card) {
    return (
      <View>
        <Text testID="ec-empty" style={body}>{t('emergency.empty')}</Text>
        {p.canEdit ? <Pressable testID="ec-add" accessibilityRole="button" accessibilityLabel={t('emergency.addCard')} onPress={p.onAdd} style={button(true)}><Text style={buttonText(true)}>{t('emergency.add')}</Text></Pressable> : null}
      </View>
    );
  }
  const card = p.card;
  const one = (heading: string, id: string, value: string) => (
    <View><Text accessibilityRole="header" style={label}>{heading}</Text><Text testID={id} style={body}>{value === '' ? notRecorded : value}</Text></View>
  );
  const list = (key: ListKey, heading: string, id: string) => (
    <View>
      <Text accessibilityRole="header" style={label}>{heading}</Text>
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
