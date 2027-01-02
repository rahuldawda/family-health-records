// STORY-134: the fields of a row, the same as on the web: "Keep the name on the paper" or "Choose a test from the list", and value, unit and range as the paper prints them. It holds nothing: what is typed is the
// caller's (core, row-form.ts), and choosing another test empties no field.
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { OWN_NAME_MAX, OWN_RANGE_MAX, OWN_UNIT_MAX, REVIEW_CONFIG, cleanTyped, markerName, testOptions, unitChoices, type FieldIssues, type PaperForm } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { RadioRow, useColors, useScale } from '../../kit.tsx';
import { useStacked } from '../../look.ts';
import { stillPress } from '../../still-press.ts';
import { Text } from '../../text.tsx';
import { ChoiceRow, ErrorLine, ReviewField } from '../fields.tsx';
import { fieldWords } from './words.ts';

const Note = ({ children, testID, live }: { children: ReactNode; testID?: string; live?: boolean }) => {
  const c = useColors();
  const sc = useScale();
  return <Text testID={testID} accessibilityLiveRegion={live ? 'polite' : undefined} style={{ ...sc.small, color: c.ink2, marginTop: space[1] }}>{children}</Text>;
};

/** One labelled field with its error. */
export function PaperField(p: { id: string; label: string; value: string; max: number; error?: string | null; onChange: (typed: string) => void }) {
  return <ReviewField label={p.label} testID={p.id} value={p.value} max={p.max} invalid={!!p.error} onChangeText={(v) => p.onChange(cleanTyped(v))} error={p.error ? <ErrorLine testID={`${p.id}-error`}>{p.error}</ErrorLine> : null} />;
}

export interface TestChoice { key: string; name: string; note?: string }
/** The search field of a test, with its list below it. The typed words are the field's own; `onPick` gets the key of the row. No test is ever offered as "nearest". */
export function TestSearch(p: { id: string; label: string; value: string; options: readonly TestChoice[]; /** The list is closed: a test is chosen. */ picked: boolean; error?: string | null; none?: string; /** Said under the field, e.g. that the test is not in the list. */ line?: string; onType: (typed: string) => void; onPick: (key: string) => void }) {
  const c = useColors();
  const sc = useScale();
  const typed = p.value.trim() !== '';
  const open = typed && !p.picked;
  return (
    <View>
      <PaperField id={p.id} label={p.label} value={p.value} max={OWN_NAME_MAX} error={p.error} onChange={p.onType} />
      {open ? p.options.map((o) => (
        <Pressable key={o.key} accessibilityRole="button" accessibilityLabel={[o.name, o.note].filter(Boolean).join(', ')} testID={`${p.id}-option-${o.key}`} {...stillPress(() => p.onPick(o.key))} style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center' }}>
          <Text style={{ ...sc.body, color: c.ink }}>{o.name}{o.note ? <Text style={{ color: c.ink3 }}>{['', o.note].join(' ')}</Text> : null}</Text>
        </Pressable>
      )) : null}
      {open && p.options.length === 0 && p.none ? <Note live>{p.none}</Note> : null}
      {typed && p.line ? <Note live testID={`${p.id}-line`}>{p.line}</Note> : null}
    </View>
  );
}
const listOptions = (query: string): TestChoice[] => testOptions(query).slice(0, 12).map((o) => ({ key: o.code, name: o.name }));

/** Value, unit and report range. The unit is free text for an own test and a choice for a listed one; what the paper prints stays in the choice when the test does not take it. */
export function ReadingFields({ id, form, issues, set }: { id: string; form: PaperForm; issues: FieldIssues; set: (p: Partial<PaperForm>) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = fieldWords(t, form, issues);
  const { units, chosen } = unitChoices(form);
  const stacked = useStacked();
  const typed = form.use === 'own' || form.markerCode === null;
  const beside = typed && !stacked && !sc.calm;
  const half = beside ? ({ width: '47%' } as const) : null;
  return (
    <View>
      <View style={beside ? { flexDirection: 'row', justifyContent: 'space-between' } : null}>
      <View style={half}><PaperField id={`${id}-value`} label={t('review.change.value')} value={form.value} max={REVIEW_CONFIG.maxValueChars} error={words.value} onChange={(value) => set({ value })} /></View>
      {typed ? <View style={half}><PaperField id={`${id}-unit`} label={t('review.change.unit')} value={form.unit} max={OWN_UNIT_MAX} error={words.unit} onChange={(unit) => set({ unit })} /></View> : null}
      </View>
      {typed ? null : (
        <View>
          <Text style={{ ...sc.small, color: c.ink2, marginTop: space[5] }}>{t('review.change.unit')}</Text>
          <View testID={`${id}-unit`} accessibilityRole="radiogroup" accessibilityLabel={t('review.change.unit')}>
            {units.map((u) => <ChoiceRow key={u} label={u} selected={u === chosen} testID={`${id}-unit-${u}`} onPress={() => set({ unit: u })} />)}
          </View>
          {words.unit ? <ErrorLine testID={`${id}-unit-error`}>{words.unit}</ErrorLine> : null}
        </View>
      )}
      <PaperField id={`${id}-range`} label={t('trends.table.range')} value={form.range} max={OWN_RANGE_MAX} error={words.range} onChange={(range) => set({ range })} />
    </View>
  );
}

/** The whole form of a row. `personName`: whose next report will know the name. `askSample`: the paper does not say which sample it is, and neither does the name yet. */
export function PaperFields({ id, title, form, issues, personName, askSample, set }: { id: string; title: string; askSample: boolean; form: PaperForm; issues: FieldIssues; personName: string; set: (p: Partial<PaperForm>) => void }) {
  const { t } = useTranslation();
  const words = fieldWords(t, form, issues);
  const [query, setQuery] = useState(form.markerCode ? markerName(form.markerCode) : '');
  const own = form.use === 'own';
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={{ marginTop: space[3] }}>
        <RadioRow testID={`${id}-keep`} title={t('checkAll.form.keep')} checked={own} onPress={() => set({ use: 'own' })} />
        <RadioRow testID={`${id}-choose`} title={t('checkAll.form.choose')} checked={!own} onPress={() => set({ use: 'listed' })} />
      </View>
      {own ? (
        <>
          <PaperField id={`${id}-name`} label={t('checkAll.form.name')} value={form.name} max={OWN_NAME_MAX} error={words.name} onChange={(name) => set({ name })} />
          {askSample ? <Note testID={`${id}-sample`}>{t('checkAll.askSample')}</Note> : null}
          <Note>{t('checkAll.form.keepLine', { name: personName })}</Note>
        </>
      ) : (
        <TestSearch
          id={`${id}-test`} label={t('review.unread.test')} value={query} options={listOptions(query)} picked={form.markerCode !== null} error={words.test} none={t('review.unread.noMatch')}
          onType={(q) => { setQuery(q); set({ markerCode: null }); }} onPick={(code) => { setQuery(markerName(code)); set({ markerCode: code }); }}
        />
      )}
      <ReadingFields id={id} form={form} issues={issues} set={set} />
    </View>
  );
}
