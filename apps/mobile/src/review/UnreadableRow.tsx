import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { allowedUnits, cleanTyped, hasSign, signChoices, splitSign, ungrouped, markerDictionary, validateChange, type ReviewState, type ReviewStore, type ReviewValue, type ValueSign } from '@fhr/core';
import { signId, signSpoken, signWord } from '../corrections/words.ts';
import { size, space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { Body, Button, useColors, useScale } from '../kit.tsx';
import { ChoiceRow, ErrorLine, ReviewField } from './fields.tsx';
import { ValueFrame } from './Frame.tsx';
import { SaveNotices } from './Notices.tsx';
import { MoreMenu } from './parts.tsx';
import type { Pictures } from './pictures.ts';
import { stillPress } from '../still-press.ts';
import { useUnsavedWork } from '../unsaved-work.ts';

interface Option { code: string; name: string; hay: string }
const OPTIONS: Option[] = markerDictionary.entries.map((e) => {
  const syn = [...((e as { synonyms?: string[] }).synonyms ?? []), ...((e as { abbreviations?: string[] }).abbreviations ?? [])];
  return { code: e.code, name: e.name, hay: [e.name, ...syn].join(' ').toLowerCase() };
});

/** VR-4 Unreadable row: the person searches the test, types the value and chooses the unit from the picture; saved `confirmed` with the chosen test. "Not a test result" is in More. */
export function UnreadableRow(p: {
  state: ReviewState; store: ReviewStore; pictures: Pictures; value: ReviewValue; docDate: string | null; personName: string | null; forName: string;
  canAnswer: boolean; online: boolean; footer: ReactNode; onBack: () => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const radius = useRadius();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Option | null>(null);
  // the sign and the number are two fields (OD-037): the number field never holds the sign
  const stored = p.value.valueOriginal ?? '';
  const [value, setValue] = useState(() => splitSign(stored).number);
  const [sign, setSign] = useState<ValueSign>(() => splitSign(stored).sign);
  const [unit, setUnit] = useState('');
  const [error, setError] = useState<'number' | 'numberOnly' | 'unit' | 'test' | null>(null);
  useUnsavedWork(query !== '' || value !== splitSign(stored).number || sign !== splitSign(stored).sign || unit !== '');
  const q = query.trim().toLowerCase();
  const matches = useMemo(() => (q === '' || chosen ? [] : OPTIONS.filter((o) => o.hay.includes(q)).slice(0, 12)), [q, chosen]);
  const units = allowedUnits(chosen?.code);
  const may = p.canAnswer && p.state.problem !== 'refused';
  const blocked = !p.online || p.state.saving;
  const choose = (o: Option) => { setChosen(o); setQuery(o.name); setUnit(allowedUnits(o.code)[0] ?? ''); setError(null); };
  const save = async () => {
    if (hasSign(value)) { setError('numberOnly'); return; }
    const check = validateChange({ markerCode: chosen?.code ?? null, value: ungrouped(value), unit });
    if (!check.ok) { setError(check.messageKey === 'review.change.number' ? 'number' : check.messageKey === 'review.change.test' ? 'test' : 'unit'); return; }
    setError(null);
    await p.store.change({ value, sign, unit: check.unit, markerCode: chosen?.code });
  };
  const fieldError = error === 'number' || error === 'numberOnly' || p.state.problem === 'field';
  // the notices stand straight under "Save", before "Skip" and "More" (design section 159)
  const bar = (
    <View>
      {may ? <Button kind="primary" testID="unreadable-save" label={t('review.unread.save')} disabled={blocked} onPress={() => { if (!blocked) void save(); }} /> : null}
      <SaveNotices state={p.state} store={p.store} online={p.online || !may} below />
      {may ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Button kind="text" testID="unreadable-skip" label={t('review.unread.skip')} onPress={() => p.store.skip()} />
          <MoreMenu buttonId="unreadable-more" disabled={blocked} onNotResult={() => p.store.answer('notResult')} />
        </View>
      ) : null}
    </View>
  );
  return (
    <ValueFrame state={p.state} store={p.store} pictures={p.pictures} value={p.value} docDate={p.docDate} personName={p.personName} title={t('review.unread.title')} titleId="unreadable-title" onBack={p.onBack} footer={p.footer} bar={bar}>
      <Body testID="unreadable-line">{t('review.unread.line')}</Body>
      {may ? (
        <>
          <ReviewField label={t('review.unread.test')} value={query} testID="unreadable-test" invalid={error === 'test'} onChangeText={(v) => { setQuery(cleanTyped(v)); setChosen(null); setError(null); }}
            error={error === 'test' ? <ErrorLine testID="unreadable-test-error">{t('review.change.test')}</ErrorLine> : null} />
          {matches.length === 0 && q !== '' && !chosen ? <Body muted>{t('review.unread.noMatch')}</Body> : null}
          {matches.map((o) => (
            <Pressable key={o.code} accessibilityRole="button" accessibilityLabel={o.name} testID={`unreadable-test-option-${o.code}`} {...stillPress(() => choose(o))}
              style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center', paddingHorizontal: space[3], marginTop: space[1], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}>
              <Text style={[sc.body, { color: c.onSurface }]}>{o.name}</Text>
            </Pressable>
          ))}
          <ReviewField label={t('review.change.value')} value={value} testID="unreadable-value" numeric invalid={fieldError} onChangeText={(v) => { setValue(cleanTyped(v)); setError(null); }}
            error={fieldError ? <ErrorLine testID="unreadable-value-error">{error === 'numberOnly' ? t('changes.numberOnly') : t('review.change.number')}</ErrorLine> : null} />
          <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], fontWeight: '700' }]}>{t('changes.sign.label')}</Text>
          <View testID="unreadable-sign" accessibilityRole="radiogroup" accessibilityLabel={t('changes.sign.label')}>
            {signChoices(stored).map((s) => <ChoiceRow key={s} label={signWord(t, s)} spoken={signSpoken(t, s)} selected={s === sign} testID={`unreadable-sign-${signId(s)}`} onPress={() => { setSign(s); setError(null); }} />)}
          </View>
          <Text style={[sc.body, { color: c.onSurface, marginTop: space[3], fontWeight: '700' }]}>{t('review.change.unit')}</Text>
          <View testID="unreadable-unit" accessibilityRole="radiogroup">
            {units.map((u) => <ChoiceRow key={u} label={u} selected={u === unit} testID={`unreadable-unit-${u}`} onPress={() => { setUnit(u); setError(null); }} />)}
          </View>
          {error === 'unit' ? <ErrorLine testID="unreadable-unit-error">{t('review.change.unitMismatch', { test: chosen?.name ?? '' })}</ErrorLine> : null}
        </>
      ) : <Body testID="review-readonly" muted>{t('review.onlyThese', { name: p.forName })}</Body>}
    </ValueFrame>
  );
}
