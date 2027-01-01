import { useRef, useState, type ComponentRef } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { allowedUnits, cleanTyped, hasSign, signChoices, splitSign, ungrouped, parseUnit, validateChange, type ReviewState, type ReviewStore, type ReviewValue, type ValueSign } from '@fhr/core';
import { signId, signSpoken, signWord } from '../corrections/words.ts';
import { space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { KeyboardSafe } from '../keyboard-safe.tsx';
import { Button, Heading, useColors, useScale } from '../kit.tsx';
import { ChoiceRow, ErrorLine, ReviewField } from './fields.tsx';
import { SaveNotices } from './Notices.tsx';
import { testName } from './words.ts';
import { useStatusBarTop } from '../status-bar-top.ts';
import { useUnsavedWork } from '../unsaved-work.ts';

/** VR-3 Change this value: a sheet with the value (numeric keyboard) and the units the dictionary allows for the test. Saved at once as `confirmed`, never held; no range fields. The typed text is kept while offline or after a failed save. */
export function ChangeValue(p: { state: ReviewState; store: ReviewStore; value: ReviewValue; online: boolean; onClose: () => void }) {
  const radius = useRadius();
  useUnsavedWork(true); // open means a value is being typed
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const barTop = useStatusBarTop(); // with the keyboard open the sheet can fill the window: it ends below the status bar
  const units = allowedUnits(p.value.markerCode);
  // the sign and the number are two fields (OD-037): the number field never holds the sign
  const stored = p.value.valueOriginal ?? '';
  // when the keyboard takes room from the sheet, it scrolls only as far as "Value" and its field need to be in view, never past their top, so the test's name stays where it can (design sections 162, 163); Save is pinned below
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const room = useRef(0);
  const fieldAt = useRef({ y: 0, height: 0 });
  const fit = (height: number) => { const { y, height: tall } = fieldAt.current; if (height < room.current) scroll.current?.scrollTo({ y: Math.min(y, Math.max(0, y + tall - height)), animated: false }); room.current = height; };
  const [value, setValue] = useState(() => splitSign(stored).number);
  const [sign, setSign] = useState<ValueSign>(() => splitSign(stored).sign);
  const [unit, setUnit] = useState((p.value.unitOriginal ? parseUnit(p.value.unitOriginal, p.value.markerCode ?? '') : null) ?? units[0] ?? '');
  const [error, setError] = useState<'number' | 'numberOnly' | 'unit' | null>(null);
  const name = testName(p.value);
  const save = async () => {
    if (hasSign(value)) { setError('numberOnly'); return; }
    const check = validateChange({ markerCode: p.value.markerCode, value: ungrouped(value), unit });
    if (!check.ok) { setError(check.messageKey === 'review.change.number' ? 'number' : 'unit'); return; }
    setError(null);
    const ok = await p.store.change({ value, sign, unit: check.unit });
    if (ok) p.onClose();
  };
  const fieldError = error === 'number' || error === 'numberOnly' || p.state.problem === 'field';
  const blocked = !p.online || p.state.saving;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <KeyboardSafe style={{ backgroundColor: c.scrim }} contentStyle={{ justifyContent: 'flex-end', paddingTop: barTop }}>
        <View testID="review-change" accessibilityViewIsModal style={{ backgroundColor: c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '100%' }}>
          <ScrollView ref={scroll} onLayout={(e) => fit(e.nativeEvent.layout.height)} keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
            <Heading testID="review-change-title">{t('review.change.title')}</Heading>
            <Text testID="review-change-test" style={[sc.body, { color: c.onSurface }]}>{name}</Text>
            <View collapsable={false} onLayout={(e) => { fieldAt.current = e.nativeEvent.layout; }}>
              <ReviewField label={t('review.change.value')} value={value} onChangeText={(v) => { setValue(cleanTyped(v)); setError(null); }} testID="review-change-value" numeric invalid={fieldError} focusOnOpen
                hint={t('review.change.hint')} hintTestID="review-change-hint" error={fieldError ? <ErrorLine testID="review-change-value-error">{error === 'numberOnly' ? t('changes.numberOnly') : t('review.change.number')}</ErrorLine> : null} />
            </View>
            <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], fontWeight: '700' }]}>{t('changes.sign.label')}</Text>
            <View testID="review-change-sign" accessibilityRole="radiogroup" accessibilityLabel={t('changes.sign.label')}>
              {signChoices(stored).map((s) => <ChoiceRow key={s} label={signWord(t, s)} spoken={signSpoken(t, s)} selected={s === sign} testID={`review-change-sign-${signId(s)}`} onPress={() => { setSign(s); setError(null); }} />)}
            </View>
            <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], fontWeight: '700' }]}>{t('review.change.unit')}</Text>
            <View testID="review-change-unit" accessibilityRole="radiogroup">
              {units.map((u) => <ChoiceRow key={u} label={u} selected={u === unit} testID={`review-change-unit-${u}`} onPress={() => { setUnit(u); setError(null); }} />)}
            </View>
            {error === 'unit' ? <ErrorLine testID="review-change-unit-error">{t('review.change.unitMismatch', { test: name })}</ErrorLine> : null}
            <SaveNotices state={p.state} store={p.store} online={p.online} inDialog />
          </ScrollView>
          {/* pinned in the sheet: with the keyboard open and many units listed, Save is never off screen. This box never shrinks: only the part above gives way. */}
          <View>
            <Button kind="primary" testID="review-change-save" label={t('review.change.save')} disabled={blocked} onPress={() => void save()} />
            <Button kind="text" testID="review-change-cancel" label={t('common.cancel')} onPress={p.onClose} />
          </View>
        </View>
      </KeyboardSafe>
    </Modal>
  );
}
