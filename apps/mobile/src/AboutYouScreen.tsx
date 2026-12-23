import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkDateOfBirth, parseTypedDate, type DateOfBirthInput } from '@fhr/core';
import { Banner, Body, Button, Field, Screen, Title } from './kit.tsx';

export interface AboutYouScreenProps {
  initialName: string;
  initialDate?: DateOfBirthInput;
  handover?: boolean;
  online?: boolean;
  /** `unsure`: the save got no answer and could not be read back. */
  status?: 'idle' | 'saving' | 'failed' | 'unsure' | 'under_18';
  showErrors?: boolean;
  /** 'YYYY-MM-DD' in India. */
  today: string;
  onContinue: (v: { full_name: string; date_of_birth: string }) => void;
  onOk: () => void;
}

const typed = (d?: DateOfBirthInput) => (d ? `${d.day} ${d.month} ${d.year}`.trim() : '');

/** FS-1 About you (STORY-100, Android). The date is one typed field ("12 3 1954"); the check is core's. The age decision is the server's. */
export function AboutYouScreen(p: AboutYouScreenProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(p.initialName);
  const [dob, setDob] = useState(typed(p.initialDate));
  const [tried, setTried] = useState(false);
  const online = p.online ?? true;
  const status = p.status ?? 'idle';

  if (status === 'under_18') {
    return (
      <Screen footer={<Button kind="primary" testID="about-under18-ok" label={t('family.about.under18.ok')} onPress={p.onOk} />}>
        <Title testID="about-under18-title">{t('family.about.under18.title')}</Title>
      </Screen>
    );
  }

  const parts = parseTypedDate(dob);
  const filled = dob.trim() !== '' && parts.day !== '' && parts.month !== '' && parts.year !== '';
  const busy = status === 'saving';
  const reason = !online ? t('family.needsConnection') : name.trim() === '' ? t('family.nameNeeded') : !filled ? t('family.about.reasonDate') : null;
  const disabled = reason !== null || busy;
  const check = filled ? checkDateOfBirth(parts, p.today) : null;
  const bad = check && !check.ok ? check : null;
  const errorText = bad
    ? { day: t('family.dob.day'), month: t('family.dob.month'), year: t('family.dob.year'), future: t('family.dob.future'), not_a_date: t('family.dob.notADate') }[bad.error]
    : null;
  const showError = (p.showErrors || tried) && errorText !== null;

  const press = () => {
    if (disabled) return;
    setTried(true);
    if (check && check.ok) p.onContinue({ full_name: name.trim(), date_of_birth: check.iso });
  };

  return (
    <Screen
      footer={(
        <>
          {reason ? <Body testID="about-reason" muted live>{reason}</Body> : null}
          <Button kind="primary" testID="about-continue" label={busy ? t('family.saving') : t('common.continue')} disabled={disabled} onPress={press} />
        </>
      )}
    >
      <Title testID="about-you-title">{t('family.about.title')}</Title>
      {p.handover ? <Body testID="about-handover-hint" muted>{t('family.about.handover')}</Body> : null}
      {status === 'unsure' ? <Banner testID="about-unsure">{t('family.about.unsure')}</Banner> : null}
      {status === 'failed' ? <Banner testID="about-banner" error>{t('family.about.failed')}</Banner> : null}
      <Field testID="about-name" label={t('family.about.name')} value={name} onChangeText={setName} autoComplete="name" />
      <Field testID="about-dob" label={t('family.about.dob')} value={dob} onChangeText={setDob} keyboardType="numeric" autoComplete="off" invalid={showError} />
      <Body muted>{t('family.about.hint')}</Body>
      {showError ? <Banner testID="about-error" error>{errorText}</Banner> : null}
    </Screen>
  );
}
