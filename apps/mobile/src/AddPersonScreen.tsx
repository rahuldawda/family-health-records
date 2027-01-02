import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkDateOfBirth, parseTypedDate, type DateOfBirthInput } from '@fhr/core';
import { BackButton, Banner, Body, Button, Field, Heading, RadioRow, Screen, Title } from './kit.tsx';
import { useMissing } from './missing.ts';

export type Relationship = 'parent' | 'spouse_or_partner' | 'child' | 'sibling' | 'grandparent' | 'other';

export interface AddPersonScreenProps {
  initialName?: string;
  initialDate?: DateOfBirthInput;
  /** No default: nothing is chosen until the person chooses (the server refuses a missing relationship). */
  relationship?: Relationship | null;
  showErrors?: boolean;
  online?: boolean;
  today: string;
  /** Nothing is saved here; the save happens on FS-4 (a child) or FS-6 (an adult). */
  onContinue: (v: { full_name: string; date_of_birth: string; relationship: Relationship }) => void;
  onBack: () => void;
}

/** FS-3 Add a person (Android): name, one typed date, relationship as radio rows. Saves nothing. */
export function AddPersonScreen(p: AddPersonScreenProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(p.initialName ?? '');
  const [dob, setDob] = useState(p.initialDate ? `${p.initialDate.day} ${p.initialDate.month} ${p.initialDate.year}`.trim() : '');
  const [rel, setRel] = useState<Relationship | null>(p.relationship ?? null);
  const [tried, setTried] = useState(false);
  const online = p.online ?? true;
  const parts = parseTypedDate(dob);
  const filled = dob.trim() !== '' && parts.day !== '' && parts.month !== '' && parts.year !== '';
  const nameOk = name.trim() !== '';
  const missing = useMissing(!nameOk ? { field: 'name', words: t('family.add.reason.name') } : !filled ? { field: 'dob', words: t('family.add.reason.date') } : !rel ? { field: 'relationship', words: t('common.labelValue', { label: t('family.add.relationship'), value: t('family.add.reason.relationship') }) } : null);
  const reason = online ? missing.words : t('family.needsConnection');
  const check = filled ? checkDateOfBirth(parts, p.today) : null;
  const bad = check && !check.ok ? check : null;
  const dateError = bad
    ? { day: t('family.dob.day'), month: t('family.dob.month'), year: t('family.dob.year'), future: t('family.dob.future'), not_a_date: t('family.dob.notADate') }[bad.error]
    : null;
  const show = p.showErrors || tried;
  const error = !nameOk ? (p.showErrors ? t('family.nameNeeded') : null) : show ? dateError : null;
  const press = () => {
    if (!online) return;
    setTried(true);
    if (missing.ask() || !check || !check.ok || !rel) return;
    p.onContinue({ full_name: name.trim(), date_of_birth: check.iso, relationship: rel });
  };
  const options: { id: Relationship; label: string }[] = [
    { id: 'parent', label: t('family.add.rel.parent') }, { id: 'spouse_or_partner', label: t('family.add.rel.spouse_or_partner') }, { id: 'child', label: t('family.add.rel.child') },
    { id: 'sibling', label: t('family.add.rel.sibling') }, { id: 'grandparent', label: t('family.add.rel.grandparent') }, { id: 'other', label: t('family.add.rel.other') },
  ];
  return (
    <Screen
      header={<BackButton onPress={p.onBack} />}
      footer={(
        <>
          {reason ? <Body testID="add-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="add-continue" label={t('common.continue')} disabled={!online} onPress={press} />
        </>
      )}
    >
      <Title testID="add-title">{t('family.add.title')}</Title>
      <Field testID="add-name" label={t('family.add.name')} value={name} onChangeText={setName} autoComplete="off" invalid={show && !nameOk} focusKey={missing.key('name')} />
      <Field testID="add-dob" label={t('family.about.dob')} value={dob} onChangeText={setDob} keyboardType="numeric" autoComplete="off" invalid={show && nameOk && bad !== null} focusKey={missing.key('dob')} />
      <Body muted>{t('family.about.hint')}</Body>
      {error ? <Banner testID="add-error" error>{error}</Banner> : null}
      <Heading>{t('family.add.relationship')}</Heading>
      {options.map((o, i) => <RadioRow key={o.id} testID={`add-relationship-${o.id}`} title={o.label} checked={rel === o.id} onPress={() => setRel(o.id)} focusKey={i === 0 ? missing.key('relationship') : 0} />)}
      <Body testID="add-note" muted>{t('family.add.note')}</Body>
    </Screen>
  );
}
