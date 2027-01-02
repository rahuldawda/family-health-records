// S5-A8 pieces of UP-7 on the phone: a focusable text, a labelled field with its "Suggested" word, the type sheet, the people sheet and the Calm date sheet. Same ids as the web.
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text, TextInput } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { radius, space } from '@fhr/ui';
import { Body, Button, Chip, Sheet, useColors, useScale, ChoiceMark } from '../kit.tsx';
import { fieldBox, fieldLabel, flatRow } from '../look-forms.ts';
import { disabledBox } from '../disabled-look.ts';
import { PersonRow, type UploadPerson } from './UploadPersonScreen.tsx';
import type { DateIssue } from '@fhr/core';
import { stillPress } from '../still-press.ts';
import { ScrollOverField } from '../scroll-over-field.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';

/** The nine types' words, with literal keys so the key checker sees each one. */
export function useTypeWord() {
  const { t } = useTranslation();
  return (k: string | null): string => {
    switch (k) {
      case 'lab_report': return t('upload.type.lab_report');
      case 'prescription': return t('upload.type.prescription');
      case 'imaging_report': return t('upload.type.imaging_report');
      case 'discharge_summary': return t('upload.type.discharge_summary');
      case 'consultation_note': return t('upload.type.consultation_note');
      case 'vaccination': return t('upload.type.vaccination');
      case 'bill': return t('upload.type.bill');
      case 'insurance_policy': return t('upload.type.insurance_policy');
      case 'other': return t('upload.type.other');
      default: return t('upload.type.choose');
    }
  };
}

/** "14 Jun 2026" for a date-only string; '' for none or a half-typed date (formatDate throws on an invalid date, which crashed the screen while a date was being typed). */
export function dateWords(docDate: string | null): string {
  return docDate !== null && /^\d{4}-\d{2}-\d{2}$/.test(docDate) ? formatDate(docDate) : '';
}

/** The shared date messages (FS-1 words) and the one string of this screen for a future date. */
export function useDateError() {
  const { t } = useTranslation();
  return (e: DateIssue): string => {
    switch (e) {
      case 'day': return t('family.dob.day');
      case 'month': return t('family.dob.month');
      case 'year': return t('family.dob.year');
      case 'not_a_date': return t('family.dob.notADate');
      default: return t('upload.date.future');
    }
  };
}

/** A line of text that can take TalkBack focus (`focusRef`) and carries a test id. */
export function FText({ children, testID, focusRef, muted, bold }: { children: ReactNode; testID?: string; focusRef?: (node: unknown) => void; muted?: boolean; bold?: boolean }) {
  const c = useColors();
  const sc = useScale();
  return <Text ref={focusRef} testID={testID} accessible style={[sc.body, { color: muted ? c.onSurfaceVariant : c.onSurface, marginBottom: space[2], fontWeight: bold ? '700' : undefined }]}>{children}</Text>;
}

/** A labelled field with its "Suggested" word beside the label, tied for the screen reader: "Lab or hospital, Suggested". */
export function ReviewField({ label, value, onChangeText, testID, suggestedId, suggestedWord, invalid, keyboardType, maxLength, onBlur, describedBy, hintText, hintNeeded = true, error, locked }: {
  label: string; value: string; onChangeText: (v: string) => void; testID: string; suggestedId: string; suggestedWord: string | null; invalid?: boolean; keyboardType?: 'default' | 'numeric'; maxLength?: number; onBlur?: () => void; describedBy?: string; /** The format hint, shown above the field and read with it. */ hintText?: string; /** False when what stands in the field is its own example. */ hintNeeded?: boolean; /** The error, read with the field. */ error?: string; /** Shown and focusable, but cannot be changed. */ locked?: boolean;
}) {
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  // the example neither comes nor goes while the person types, so the field stays where it is
  const [typing, setTyping] = useState<{ shown: boolean } | null>(null);
  const example = hintText && (typing ? typing.shown : hintNeeded) ? hintText : undefined;
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', ...(sc.look ? { marginTop: space[5], marginBottom: 6 } : { marginTop: space[3], marginBottom: space[1] }) }}>
        <Text style={[sc.body, { color: c.onSurface, fontWeight: '700', marginRight: space[2] }, sc.look ? { ...fieldLabel(c), marginTop: 0, marginBottom: 0, fontWeight: '400' } : null]}>{label}</Text>
        {suggestedWord ? <Chip testID={suggestedId}>{suggestedWord}</Chip> : null}
      </View>
      {example ? <Text style={[sc.look ? sc.small : sc.body, { color: c.onSurfaceVariant, marginBottom: space[1] }]}>{example}</Text> : null}
      <ScrollOverField>
        <TextInput
          testID={testID} editable={!locked} accessibilityState={{ disabled: locked ?? false }} accessibilityLabel={suggestedWord ? `${label}, ${suggestedWord}` : label} accessibilityHint={[example, error, describedBy].filter(Boolean).join('. ') || undefined} value={value} onChangeText={onChangeText} onFocus={() => setTyping({ shown: hintNeeded })} onBlur={() => { setTyping(null); onBlur?.(); }} keyboardType={keyboardType} maxLength={maxLength} autoCorrect={false} autoCapitalize="none" autoComplete="off"
          style={[{ minHeight: reg.main, fontSize: sc.body.fontSize, color: locked ? c.onSurfaceVariant : c.onSurface, borderRadius: radius.lg, borderWidth: 2, borderColor: invalid ? c.error : c.outline, paddingHorizontal: space[3] }, sc.look ? fieldBox(c, invalid) : null, locked ? disabledBox(c, false) : null]}
        />
      </ScrollOverField>
    </View>
  );
}

/** A decorative picture for each type (the word stays); literal keys for the key checker. */
export function useTypeIcon() {
  const { t } = useTranslation();
  return (k: string): string => {
    switch (k) {
      case 'lab_report': return t('upload.typeIcon.lab_report');
      case 'prescription': return t('upload.typeIcon.prescription');
      case 'imaging_report': return t('upload.typeIcon.imaging_report');
      case 'discharge_summary': return t('upload.typeIcon.discharge_summary');
      case 'consultation_note': return t('upload.typeIcon.consultation_note');
      case 'vaccination': return t('upload.typeIcon.vaccination');
      case 'bill': return t('upload.typeIcon.bill');
      case 'insurance_policy': return t('upload.typeIcon.insurance_policy');
      default: return t('upload.typeIcon.other');
    }
  };
}

/** One type row: a radio mark (filled when chosen), in Calm a picture, and the word. */
function TypeRow({ k, chosen, icons, off, hint, onPick }: { k: string; chosen: boolean; icons?: boolean; off?: boolean; hint?: string; onPick: () => void }) {
  const radius = useRadius();
  const word = useTypeWord();
  const icon = useTypeIcon();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  // STORY-103 AC11: a row that is off takes the disabled colours; its mark still shows which one is chosen
  const ink = off ? c.onSurfaceVariant : c.onSurface;
  const mark = off ? c.onSurfaceVariant : c.primary;
  return (
    <Pressable
      accessibilityRole="radio" accessibilityLabel={word(k)} accessibilityHint={hint} accessibilityState={{ checked: chosen, disabled: off ?? false }} testID={`upload-type-option-${k}`} {...stillPress(off ? undefined : onPick)}
      style={[{ flexDirection: 'row', alignItems: 'center', minHeight: reg.row, padding: space[3], marginBottom: space[2], borderWidth: 2, borderRadius: radius.md, borderColor: chosen ? c.primary : c.outlineVariant, backgroundColor: chosen ? c.primaryContainer : 'transparent' }, off && !sc.look ? disabledBox(c, chosen) : null, sc.look ? { ...flatRow, minHeight: 48, paddingVertical: space[2] } : null]}
    >
      {sc.look ? <ChoiceMark on={chosen} round off={off} /> : <View importantForAccessibility="no" style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: mark, backgroundColor: chosen ? mark : 'transparent', marginRight: space[3] }} />}
      {icons ? <Text importantForAccessibility="no" accessibilityElementsHidden style={[sc.body, { color: ink, marginRight: space[3] }]}>{icon(k)}</Text> : null}
      <Text style={[sc.body, { color: ink, fontWeight: sc.look ? '400' : '700', flex: 1 }]}>{word(k)}</Text>
    </Pressable>
  );
}

export function TypeRows({ types, chosen, onPick, icons, off, hint }: { types: readonly string[]; chosen: string | null; onPick: (k: string) => void; icons?: boolean; off?: boolean; hint?: string }) {
  return <>{types.map((k) => <TypeRow key={k} k={k} chosen={chosen === k} icons={icons} off={off} hint={hint} onPick={() => onPick(k)} />)}</>;
}

export function TypeSheet({ types, chosen, onPick, onClose }: { types: readonly string[]; chosen: string | null; onPick: (k: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet onClose={onClose}>
      <View testID="upload-type-sheet">
        <Body>{t('upload.type.sheetTitle')}</Body>
        <TypeRows types={types} chosen={chosen} onPick={onPick} />
        <Button kind="text" testID="upload-type-close" label={t('upload.type.close')} onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** "Who is this for?" in a sheet: the UP-2 rows (`upload-person-<id>`) and `upload-continue`. */
export function PeopleSheet({ people, onlyId, current, onPick, onClose }: { people: UploadPerson[]; onlyId: string | null; current: string; onPick: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState(current);
  const limited = onlyId !== null;
  return (
    <Sheet onClose={onClose}>
      <View testID="upload-person-sheet">
        <Body>{t('upload.personTitle')}</Body>
        {people.map((x) => {
          const off = x.waiting === true || (limited && x.id !== onlyId);
          return <PersonRow key={x.id} person={x} chosen={sel === x.id} off={off} reason={x.waiting ? t('upload.personNeedsConsent') : null} onChoose={() => setSel(x.id)} />;
        })}
        {limited ? <Body muted>{t('upload.personOnlyYou')}</Body> : null}
        <Button kind="primary" testID="upload-continue" label={t('upload.personContinue')} onPress={() => onPick(sel)} />
        <Button kind="text" testID="upload-people-close" label={t('upload.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** Calm: change the date in a sheet, typed as "5 3 2019" (a pick is never gesture-only). Done with a bad date keeps it open and says why. */
export function CalmDateSheet({ raw, issueOf, onDone, onClose }: { raw: string; issueOf: (raw: string) => DateIssue | null; onDone: (raw: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const message = useDateError();
  const [v, setV] = useState(raw);
  const [tried, setTried] = useState(false);
  const issue = issueOf(v);
  return (
    <Sheet onClose={onClose}>
      <View testID="upload-date-sheet">
        <ReviewField label={t('upload.date.legend')} hintText={t('upload.date.hintPhone')} error={tried && issue ? message(issue) : undefined} hintNeeded={v.trim() === '' || issue !== null} value={v} onChangeText={setV} testID="upload-date" suggestedId="upload-date-suggested" suggestedWord={null} keyboardType="numeric" invalid={tried && issue !== null} onBlur={() => setTried(true)} />
        {tried && issue ? <Body testID="upload-date-error" live>{message(issue)}</Body> : null}
        <Button kind="primary" testID="upload-date-save" label={t('upload.date.done')} onPress={() => { if (issue) { setTried(true); return; } onDone(v); }} />
        <Button kind="text" testID="upload-date-cancel" label={t('upload.date.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}
