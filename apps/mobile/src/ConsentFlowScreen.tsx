import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './text.tsx';
import { useTranslation } from 'react-i18next';
import { createConsentFlow, type ConsentResult, type ConsentTextVersions } from '@fhr/core';
import { roleKeys, size, space } from '@fhr/ui';
import { EmergencySlot } from './home/EmergencySlot.tsx';
import { BackButton, Banner, Body, Button, ChoiceMark, Heading, Screen, Title, useColors, useScale } from './kit.tsx';
import { Bullets, StepLine } from './look-parts.tsx';
import { useLook, useStacked } from './look.ts';
import { useRegular, useRadius } from './regular-sizes.tsx';
import { YourData, type YourDataProps } from './YourData.tsx';
import { stillPress } from './still-press.ts';

export interface ConsentFlowScreenProps {
  textVersions: ConsentTextVersions;
  /** How many people of the family can sign in; 0: not known, and the line is left out (a family always has one). */
  memberCount: number;
  busy?: boolean;
  error?: 'offline' | 'failed' | null;
  /** One line before step 1 (after "Keep my account": why the screens come again). */
  note?: string;
  onClosed: () => void;
  onAcknowledged: (result: ConsentResult) => void;
  onOpenPolicy: () => void;
  /** Filled in with what system Back does on this screen: CN-2 to CN-4 go one step back, CN-1 is "Not now". */
  backRef?: { current: (() => void) | null };
  /** STORY-110: a member who has to agree again. Three screens, no CN-4: "Continue" on CN-3 records, "Not now" on each records nothing. The title says "We changed" unless the person withdrew before; the family sentence shows only while the family can see (AC17). */
  again?: { familyCanSee: boolean; withdrewBefore: boolean; saving: boolean; error: 'unsure' | 'failed' | null; online: boolean; onAgree: () => void; onEmergency: () => void; /** Shown in place of the screens (download or delete, AC12); the step is kept. */ aside?: ReactNode } & Omit<YourDataProps, 'online' | 'busy'>;
}

/** The words beside the tick of CN-2, in the text size of the look. */
function TickText({ children }: { children: ReactNode }) {
  const c = useColors();
  const sc = useScale();
  return <Text style={{ flex: 1, ...sc.body, color: c.onSurface }}>{children}</Text>;
}

/** The tick in the box of CN-2. */
function TickMark() {
  const { t } = useTranslation();
  const c = useColors();
  return <Text importantForAccessibility="no" style={{ color: c.onAccent, fontSize: useRegular().close.title.size, fontWeight: '700' }}>{t('common.iconTick')}</Text>;
}

/** The title of a step takes TalkBack focus as the step appears; not on a return to a row, which has it. Decided once: the wish for the row is forgotten as soon as it has the focus. */
function StepTitle({ returning, testID, children }: { returning: boolean; testID?: string; children: ReactNode }) {
  const [focus] = useState(!returning);
  return <Title testID={testID} focus={focus}>{children}</Title>;
}

/** CN-1 to CN-4, shown before Google sign-in. The state machine is core's; this draws it. No pre-ticked box. */
export function ConsentFlowScreen(p: ConsentFlowScreenProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const look = useLook();
  const large = useStacked(); // in large text the bar is short of room: the button stays close to the tick, the reason after it
  const [flow] = useState(() => createConsentFlow({ textVersions: p.textVersions }));
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const act = (fn: () => void) => { fn(); bump(); };
  const raw = flow.step();
  const step = raw === 'done' ? 'please_read' : raw;
  useEffect(() => { if (flow.step() === 'closed') p.onClosed(); });
  const { backRef } = p;
  const member = p.again !== undefined;
  // For a member who agrees again, system Back on CN-1 leaves the app and does not sign out (design contract STORY-110, 1).
  useEffect(() => {
    if (!backRef) return;
    backRef.current = member && raw === 'what_we_keep' ? null : () => { if (flow.step() === 'what_we_keep') flow.notNow(); else flow.back(); bump(); };
    return () => { backRef.current = null; };
  }, [backRef, flow, member, raw]);
  if (step === 'closed') return null;
  if (p.again?.aside) return <>{p.again.aside}</>;
  const n = ['what_we_keep', 'family_visibility', 'where_data_lives', 'please_read'].indexOf(step) + 1;
  const ticked = flow.understood();
  const again = p.again;
  const changed = again !== undefined && !again.withdrewBefore && step === 'what_we_keep';
  const returning = !!again?.focusRow;
  const notNow = (kind: 'text' | 'outlined') => again ? (
    <>
      <Button kind={kind} testID="consent-not-now" disabled={again.saving} onPress={() => act(() => flow.notNow())} label={t('common.notNow')} />
      <Body testID="consent-again-not-now-line" muted>{t('consent.again.notNowPhone')}</Body>
      {step === 'what_we_keep' ? null : <Button kind="text" testID="consent-back" onPress={() => act(() => { flow.back(); })} label={t('common.back')} />}
      <EmergencySlot onOpen={again.onEmergency} testId="consent-again-emergency" />
      <YourData {...again} busy={again.saving} onDownload={() => { act(() => flow.setUnderstood(false)); again.onDownload(); }} onDelete={() => { act(() => flow.setUnderstood(false)); again.onDelete(); }} />
    </>
  ) : null;

  const reason = ticked ? null : <Body testID="consent-reason" muted live>{t('consent.family.reason')}</Body>;
  const actions = (
    <>
      {step === 'what_we_keep' ? (
        <>
          {again ? <Button kind="text" testID="consent-policy-link" onPress={p.onOpenPolicy} label={t('consent.what.policy')} /> : null}
          <Button kind="primary" testID="consent-next" onPress={() => act(() => { flow.next(); })} label={t('common.continue')} />
          {again ? null : <Button kind="text" testID="consent-not-now" onPress={() => act(() => flow.notNow())} label={t('common.notNow')} />}
          {again ? null : <Button kind="text" testID="consent-policy-link" onPress={p.onOpenPolicy} label={t('consent.what.policy')} />}
          {notNow('text')}
        </>
      ) : null}
      {step === 'family_visibility' ? (
        <>
          <Pressable
            testID="consent-understood" accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={t('consent.family.understood')}
            {...stillPress(() => act(() => flow.setUnderstood(!ticked)))}
            style={look ? { flexDirection: 'row', alignItems: 'center', minHeight: size.target, paddingVertical: space[2], marginBottom: space[1] } : { flexDirection: 'row', alignItems: 'center', minHeight: size.target, padding: space[3], borderRadius: radius.md, backgroundColor: c.surfaceContainer }}
          >
            {look ? <ChoiceMark on={ticked} /> : <View style={{ width: 32, height: 32, marginRight: space[3], borderWidth: 3, borderRadius: radius.xs, borderColor: c.primary, backgroundColor: ticked ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{ticked ? <TickMark /> : null}</View>}
            <TickText>{t('consent.family.understood')}</TickText>
          </Pressable>
          {look && !large ? reason : null}
          <Button kind="primary" tight={look} testID="consent-agree" disabled={!ticked} onPress={() => act(() => { flow.agree(); })} label={t('consent.family.agree')} />
          {look && !large ? null : reason}
          {again ? notNow(look ? 'text' : 'outlined') : <Button kind={look ? 'text' : 'outlined'} testID="consent-decline" onPress={() => act(() => flow.decline())} label={t('consent.family.decline')} />}
        </>
      ) : null}
      {step === 'where_data_lives' && !again ? (
        <>
          <Button kind="primary" testID="consent-next" onPress={() => act(() => { flow.next(); })} label={t('common.continue')} />
        </>
      ) : null}
      {step === 'where_data_lives' && again ? (
        <>
          {again.error === 'failed' ? <Banner error testID="consent-again-error">{t('disclaimer.saveFailed')}</Banner> : null}
          {again.error === 'unsure' ? <Banner testID="consent-save-unsure">{t('consent.saveUnsure')}</Banner> : null}
          {again.online ? null : <Body muted>{t('family.needsConnection')}</Body>}
          <Button kind="primary" testID="consent-next" disabled={again.saving || !again.online} onPress={() => again.onAgree()} label={again.saving ? t('disclaimer.saving') : t('common.continue')} />
          {notNow('text')}
        </>
      ) : null}
      {step === 'please_read' ? (
        <>
          {p.error === 'offline' ? <Banner error>{t('signin.status.offline')}</Banner> : null}
          {p.error === 'failed' ? <Banner error>{t('signin.status.failed')}</Banner> : null}
          <Button
            kind="primary" testID="consent-acknowledge" disabled={p.busy ?? false} label={p.busy ? t('signin.status.loading') : t('consent.read.cta')}
            onPress={() => { flow.acknowledge(); const r = flow.result(); if (r) p.onAcknowledged(r); bump(); }}
          />
          <View style={look ? { marginTop: space[2] } : null}><Body muted>{t('consent.read.next')}</Body></View>
        </>
      ) : null}
    </>
  );

  const back = !again && step !== 'what_we_keep' && raw !== 'done' ? <BackButton testID="consent-back" onPress={() => act(() => { flow.back(); })} /> : null;
  const where = <Body testID="consent-step" muted tight={look}>{again ? t('consent.again.step', { n }) : t('consent.step', { n })}</Body>;
  // drawing 19: Back and the step share a line, above a short line for each step; both stay while the text scrolls
  const top = look ? (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', minHeight: size.target }}>
        <View>{back}</View>
        {where}
      </View>
      <StepLine n={n} of={again ? 3 : 4} />
    </View>
  ) : back ?? undefined;
  // A new Screen for each step, so that each one starts at its top.
  return (
    <Screen
      key={step}
      toEnd={returning}
      header={top}
      footer={again ? undefined : actions}>
      {p.note && step === 'what_we_keep' ? <Banner testID="consent-note">{p.note}</Banner> : null}
      {look ? null : where}
      {changed ? (
        <>
          <StepTitle returning={returning} testID="consent-again-title">{t('consent.again.title')}</StepTitle>
          {again?.familyCanSee ? <Body testID="consent-again-family">{t('consent.again.family')}</Body> : null}
          <Body testID="consent-again-why">{t('consent.again.why')}</Body>
          <Heading>{t('consent.what.title')}</Heading>
        </>
      ) : null}
      {step === 'what_we_keep' && !changed ? <StepTitle returning={returning}>{t('consent.what.title')}</StepTitle> : null}
      {step === 'family_visibility' ? <StepTitle returning={returning}>{t('consent.family.title')}</StepTitle> : null}
      {step === 'where_data_lives' ? <StepTitle returning={returning}>{t('consent.where.title')}</StepTitle> : null}
      {step === 'please_read' ? <StepTitle returning={returning}>{t('consent.read.title')}</StepTitle> : null}
      <View testID="consent-body" accessible={step !== 'where_data_lives'}>
        {step === 'what_we_keep' ? (
          <>
            <Bullets lines={[t('consent.what.b1'), t('consent.what.b2'), t('consent.what.b3'), t('consent.what.b4'), t('consent.what.b5')]} />
            <Body>{t('consent.what.why')}</Body>
            <Body>{t('consent.what.promise')}</Body>
            <Body>{t('consent.what.adults')}</Body>
          </>
        ) : null}
        {step === 'family_visibility' ? (
          <>
            <Body>{t('consent.family.body')}</Body>
            {p.memberCount > 0 ? <Body>{t('consent.family.count', { count: p.memberCount })}</Body> : null}
            <Bullets lines={roleKeys.map((r) => t('common.labelValue', { label: t(r.name), value: t(r.meaning) }))} />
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
      {again ? actions : null}
    </Screen>
  );
}
