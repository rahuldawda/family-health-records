// S5-A8 pieces of UP-7 on the phone: a focusable text, a labelled field with its "Suggested" word, the type sheet, the people sheet and the Calm date sheet. Same ids as the web.
import { useState, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, space } from '@fhr/ui';
import { Body, Button, Chip, RadioRow, Sheet, useColors, useScale } from '../kit.tsx';
import { PersonRow, type UploadPerson } from './UploadPersonScreen.tsx';
import type { DateIssue } from './reviewForm.ts';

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
export function ReviewField({ label, value, onChangeText, testID, suggestedId, suggestedWord, invalid, keyboardType, maxLength, onBlur, describedBy }: {
  label: string; value: string; onChangeText: (v: string) => void; testID: string; suggestedId: string; suggestedWord: string | null; invalid?: boolean; keyboardType?: 'default' | 'numeric'; maxLength?: number; onBlur?: () => void; describedBy?: string;
}) {
  const c = useColors();
  const sc = useScale();
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: space[3], marginBottom: space[1] }}>
        <Text style={[sc.body, { color: c.onSurface, fontWeight: '600', marginRight: space[2] }]}>{label}</Text>
        {suggestedWord ? <Chip testID={suggestedId}>{suggestedWord}</Chip> : null}
      </View>
      <TextInput
        testID={testID} accessibilityLabel={suggestedWord ? `${label}, ${suggestedWord}` : label} accessibilityHint={describedBy} value={value} onChangeText={onChangeText} onBlur={onBlur} keyboardType={keyboardType} maxLength={maxLength} autoCorrect={false} autoCapitalize="none" autoComplete="off"
        style={{ minHeight: 56, fontSize: sc.body.fontSize, color: c.onSurface, borderRadius: radius.sm, borderWidth: 2, borderColor: invalid ? c.error : c.outline, paddingHorizontal: space[3] }}
      />
    </View>
  );
}

export function TypeRows({ types, chosen, onPick }: { types: readonly string[]; chosen: string | null; onPick: (k: string) => void }) {
  const word = useTypeWord();
  return <>{types.map((k) => <RadioRow key={k} testID={`upload-type-option-${k}`} title={word(k)} checked={chosen === k} onPress={() => onPick(k)} />)}</>;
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
        <Body>{t('upload.date.legend')}</Body>
        <ReviewField label={t('upload.date.legend')} value={v} onChangeText={setV} testID="upload-date" suggestedId="upload-date-suggested" suggestedWord={null} keyboardType="numeric" invalid={tried && issue !== null} onBlur={() => setTried(true)} />
        <Body muted>{t('upload.date.hint')}</Body>
        {tried && issue ? <Body testID="upload-date-error">{message(issue)}</Body> : null}
        <Button kind="primary" testID="upload-date-save" label={t('upload.date.done')} onPress={() => { if (issue) { setTried(true); return; } onDone(v); }} />
        <Button kind="text" testID="upload-date-cancel" label={t('upload.date.cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}
