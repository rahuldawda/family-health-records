import { useEffect, useReducer, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { createConsentFlow, type ConsentResult, type ConsentTextVersions } from '@fhr/core';
import { roleKeys, space, radius, type } from '@fhr/ui';
import { BackButton, Banner, Body, Button, Heading, Screen, Title, useColors } from './kit.tsx';

export interface ConsentFlowScreenProps {
  textVersions: ConsentTextVersions;
  memberCount: number;
  busy?: boolean;
  error?: 'offline' | 'failed' | null;
  /** Agreeing again, signed in (after "Keep my account"): the save is said, not a sign-in. `offline` is then a save with no answer. */
  again?: boolean;
  online?: boolean;
  /** One line before step 1 (after "Keep my account": why the screens come again). */
  note?: string;
  onClosed: () => void;
  onAcknowledged: (result: ConsentResult) => void;
  onOpenPolicy: () => void;
  /** Filled in with what system Back does on this screen: CN-2 to CN-4 go one step back, CN-1 is "Not now". */
  backRef?: { current: (() => void) | null };
}

/** CN-1 to CN-4, shown before Google sign-in. The state machine is core's; this draws it. No pre-ticked box. */
export function ConsentFlowScreen(p: ConsentFlowScreenProps) {
  const { t } = useTranslation();
  const c = useColors();
  const [flow] = useState(() => createConsentFlow({ textVersions: p.textVersions }));
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const act = (fn: () => void) => { fn(); bump(); };
  const raw = flow.step();
  const step = raw === 'done' ? 'please_read' : raw;
  useEffect(() => { if (flow.step() === 'closed') p.onClosed(); });
  const { backRef } = p;
  useEffect(() => {
    if (!backRef) return;
    backRef.current = () => { if (flow.step() === 'what_we_keep') flow.notNow(); else flow.back(); bump(); };
    return () => { backRef.current = null; };
  }, [backRef, flow]);
  if (step === 'closed') return null;
  const n = ['what_we_keep', 'family_visibility', 'where_data_lives', 'please_read'].indexOf(step) + 1;
  const ticked = flow.understood();

  return (
    <Screen
      header={step !== 'what_we_keep' && raw !== 'done' ? <BackButton testID="consent-back" onPress={() => act(() => { flow.back(); })} /> : undefined}
      footer={<>
      {step === 'what_we_keep' ? (
        <>
          <Button kind="primary" testID="consent-next" onPress={() => act(() => { flow.next(); })} label={t('common.continue')} />
          <Button kind="text" testID="consent-not-now" onPress={() => act(() => flow.notNow())} label={t('common.notNow')} />
          <Button kind="text" testID="consent-policy-link" onPress={p.onOpenPolicy} label={t('consent.what.policy')} />
        </>
      ) : null}
      {step === 'family_visibility' ? (
        <>
          <Pressable
            testID="consent-understood" accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={t('consent.family.understood')}
            onPress={() => act(() => flow.setUnderstood(!ticked))}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: space[3], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}
          >
            <View style={{ width: 32, height: 32, marginRight: space[3], borderWidth: 3, borderRadius: radius.xs, borderColor: c.primary, backgroundColor: ticked ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{ticked ? <Text importantForAccessibility="no" style={{ color: c.onPrimary, fontSize: 22, fontWeight: '700' }}>{t('common.iconTick')}</Text> : null}</View>
            <Text style={{ flex: 1, fontSize: type.body.size, lineHeight: type.body.lineHeight, color: c.onSurface }}>{t('consent.family.understood')}</Text>
          </Pressable>
          <Button kind="primary" testID="consent-agree" disabled={!ticked} onPress={() => act(() => { flow.agree(); })} label={t('consent.family.agree')} />
          {ticked ? null : <Body testID="consent-reason" muted live>{t('consent.family.reason')}</Body>}
          <Button kind="outlined" testID="consent-decline" onPress={() => act(() => flow.decline())} label={t('consent.family.decline')} />
        </>
      ) : null}
      {step === 'where_data_lives' ? (
        <>
          <Button kind="primary" testID="consent-next" onPress={() => act(() => { flow.next(); })} label={t('common.continue')} />
        </>
      ) : null}
      {step === 'please_read' ? (
        <>
          {p.error === 'offline' && !p.again ? <Banner error>{t('signin.status.offline')}</Banner> : null}
          {p.error === 'failed' && !p.again ? <Banner error>{t('signin.status.failed')}</Banner> : null}
          {p.error === 'offline' && p.again ? <Banner testID="consent-save-unsure">{t('consent.saveUnsure')}</Banner> : null}
          {p.error === 'failed' && p.again ? <Banner testID="consent-save-failed" error>{t('disclaimer.saveFailed')}</Banner> : null}
          {p.again && p.online === false ? <Body muted live>{t('family.needsConnection')}</Body> : null}
          <Button
            kind="primary" testID="consent-acknowledge" disabled={(p.busy ?? false) || (p.again === true && p.online === false)} label={!p.busy ? t('consent.read.cta') : p.again ? t('disclaimer.saving') : t('signin.status.loading')}
            onPress={() => { flow.acknowledge(); const r = flow.result(); if (r) p.onAcknowledged(r); bump(); }}
          />
          {p.again ? null : <Body muted>{t('consent.read.next')}</Body>}
        </>
      ) : null}
    </>}>
      {p.note && step === 'what_we_keep' ? <Banner testID="consent-note">{p.note}</Banner> : null}
      <Body testID="consent-step" muted>{t('consent.step', { n })}</Body>
      {step === 'what_we_keep' ? <Title>{t('consent.what.title')}</Title> : null}
      {step === 'family_visibility' ? <Title>{t('consent.family.title')}</Title> : null}
      {step === 'where_data_lives' ? <Title>{t('consent.where.title')}</Title> : null}
      {step === 'please_read' ? <Title>{t('consent.read.title')}</Title> : null}
      <View testID="consent-body" accessible={step !== 'where_data_lives'}>
        {step === 'what_we_keep' ? (
          <>
            <Body>{t('consent.what.b1')}</Body><Body>{t('consent.what.b2')}</Body><Body>{t('consent.what.b3')}</Body><Body>{t('consent.what.b4')}</Body><Body>{t('consent.what.b5')}</Body>
            <Body>{t('consent.what.why')}</Body>
            <Body>{t('consent.what.promise')}</Body>
            <Body>{t('consent.what.adults')}</Body>
          </>
        ) : null}
        {step === 'family_visibility' ? (
          <>
            <Body>{t('consent.family.body')}</Body>
            <Body>{t('consent.family.count', { count: p.memberCount })}</Body>
            {roleKeys.map((r) => <Body key={r.name}>{t('common.labelValue', { label: t(r.name), value: t(r.meaning) })}</Body>)}
            <Body>{t('consent.family.leave')}</Body>
            <Body>{t('consent.family.withdraw')}</Body>
          </>
        ) : null}
        {step === 'where_data_lives' ? (
          <>
            <Heading>{t('consent.where.files.title')}</Heading><Body>{t('consent.where.files.body')}</Body>
            <Heading>{t('consent.where.db.title')}</Heading><Body>{t('consent.where.db.body')}</Body>
            <Heading>{t('consent.where.phone.title')}</Heading><Body>{t('consent.where.phone.body')}</Body>
            <Heading>{t('consent.where.backup.title')}</Heading><Body>{t('consent.where.backup.body')}</Body>
            <Heading>{t('consent.where.noAi.title')}</Heading><Body>{t('consent.where.noAi.body')}</Body>
            <Body>{t('consent.where.regions')}</Body>
          </>
        ) : null}
        {step === 'please_read' ? (
          <>
            <Body>{t('consent.read.body')}</Body>
            <Body>{t('consent.read.bold')}</Body>
          </>
        ) : null}
      </View>

    </Screen>
  );
}
