import { TextInput } from './text.tsx';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parsePastedInvite } from '@fhr/core';
import { Banner, BackButton, Body, Button, Field, Screen, Title, useColors, useScale } from './kit.tsx';
import { Line, Outside } from './outside/Outside.tsx';
import { space } from '@fhr/ui';
import { ScrollOverField } from './scroll-over-field.ts';
import { useRegular, useRadius } from './regular-sizes.tsx';

export interface InvitePreview { familyName: string; inviterFirstName: string; memberCount: number }

/** SI-2, the invite. The title names the family once; the line under it says who invited (left out when the invite has no inviter: the set-up script makes the first one)
    and how many have joined (left out at 0). Nothing else is shown; "Join" starts consent, not Google. */
export function InviteScreen(p: { preview: InvitePreview | null; loading?: boolean; failed?: boolean; error?: 'offline' | 'failed' | null; onJoin: () => void; onNotNow: () => void; onRetry: () => void }) {
  const { t } = useTranslation();
  const lines = p.preview ? [p.preview.inviterFirstName.trim() ? t('signin.invite.by', { inviter: p.preview.inviterFirstName.trim() }) : '', p.preview.memberCount > 0 ? t('signin.invite.people', { count: p.preview.memberCount }) : ''].filter(Boolean) : [];
  const { look } = useScale();
  const title = p.preview ? t('signin.invite.title', { family: p.preview.familyName }) : t('signin.invite.titlePlain');
  if (look) return (
    <Outside title={title} titleFocus={p.preview ? 1 : 0} titleId={p.preview && !lines.length ? 'invite-preview' : undefined} footer={<>
      {p.preview ? <Line small quiet>{t('signin.invite.next')}</Line> : null}
      {p.preview ? <Button kind="primary" testID="invite-join" onPress={p.onJoin} label={t('signin.invite.cta')} /> : p.failed ? <Button kind="primary" onPress={p.onRetry} label={t('common.tryAgain')} /> : null}
      <Button kind="text" testID="invite-not-now" onPress={p.onNotNow} label={t('common.notNow')} />
    </>}>
      {p.preview ? (
        lines.length ? <Line testID="invite-preview">{lines.join(' ')}</Line> : null
      ) : p.failed ? (
        <Banner error testID="invite-preview-pending">{t('signin.invite.previewFailed')}</Banner>
      ) : (
        <Line testID="invite-preview-pending" quiet>{t('signin.invite.loading')}</Line>
      )}
      {p.preview ? <Line testID="invite-adult-only" quiet>{t('signin.invite.adultOnly')}</Line> : null}
      {p.error ? <Banner error>{p.error === 'offline' ? t('signin.status.offline') : t('signin.status.failed')}</Banner> : null}
    </Outside>
  );
  // "Join" is offered only once the preview has loaded and confirmed the invite. While it loads there is only "Not now"; if it could not be
  // checked there is "Try again" and "Not now".
  return (
    <Screen
      footer={p.preview ? (
        <>
          <Button kind="primary" testID="invite-join" onPress={p.onJoin} label={t('signin.invite.cta')} />
          <Button kind="text" testID="invite-not-now" onPress={p.onNotNow} label={t('common.notNow')} />
        </>
      ) : (
        <>
          {p.failed ? <Button kind="primary" onPress={p.onRetry} label={t('common.tryAgain')} /> : null}
          <Button kind="text" testID="invite-not-now" onPress={p.onNotNow} label={t('common.notNow')} />
        </>
      )}
    >
      {/* The id says that the preview has loaded: on the line of who invited, or on the title when there is no such line. */}
      <Title focusKey={p.preview ? 1 : 0} {...(p.preview && !lines.length ? { testID: 'invite-preview' } : {})}>{title}</Title>
      {p.preview ? (
        lines.length ? <Body testID="invite-preview">{lines.join(' ')}</Body> : null
      ) : p.failed ? (
        <Banner error testID="invite-preview-pending">{t('signin.invite.previewFailed')}</Banner>
      ) : (
        <Body testID="invite-preview-pending">{t('signin.invite.loading')}</Body>
      )}
      {p.preview ? <Body testID="invite-adult-only">{t('signin.invite.adultOnly')}</Body> : null}
      {p.error ? <Banner error>{p.error === 'offline' ? t('signin.status.offline') : t('signin.status.failed')}</Banner> : null}
      {p.preview ? <Body muted>{t('signin.invite.next')}</Body> : null}
    </Screen>
  );
}

export type ProblemKind = 'unknown' | 'expired' | 'used' | 'member';

/** SI-3. One screen, variants; unknown, used and expired links from the preview all show the same words. */
export function InviteProblemScreen({ kind, onBack }: { kind: ProblemKind; onBack: () => void }) {
  const { t } = useTranslation();
  const title = kind === 'expired' ? t('signin.problem.expired') : kind === 'used' ? t('signin.problem.used') : kind === 'member' ? t('signin.problem.member') : t('signin.problem.unknown');
  return (
    <Screen footer={<Button kind="primary" onPress={onBack} label={t('common.back')} />}>
      {/* "already a member" is not a failure: it can arrive right after set-up (design section 171) */}
      <Title testID="invite-problem" error={kind !== 'member'}>{title}</Title>
      <Body>{kind === 'member' ? t('signin.problem.memberNote') : t('signin.problem.ask')}</Body>
      {kind === 'used' ? <Body testID="invite-problem-joined">{t('signin.problem.usedJoined')}</Body> : null}
    </Screen>
  );
}

/** The box for the pasted invite. */
function LinkField({ testID, value, label, onChangeText }: { testID: string; value: string; label: string; onChangeText: (v: string) => void }) {
  const radius = useRadius();
  const c = useColors();
  const reg = useRegular();
  return (
    <ScrollOverField><TextInput
      testID={testID} value={value} autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} onChangeText={onChangeText}
      style={{ minHeight: reg.main, padding: space[3], borderWidth: 2, borderColor: c.outline, borderRadius: radius.lg, fontSize: reg.type.body.size, color: c.onSurface, backgroundColor: c.surface }}
    /></ScrollOverField>
  );
}

/** SI-10, paste path (the QR scanner is a later slice). The caller passes allowedInviteOrigins(...) from invite-origins.ts. */
export function UseInviteScreen({ allowedOrigins, onToken, onBack }: { allowedOrigins: string[]; onToken: (token: string) => void; onBack: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const { look } = useScale();
  return (
    <Screen
      header={<BackButton testID="use-invite-back" onPress={onBack} />}
      footer={(
        <Button
          kind="primary" testID="invite-link-use" label={t('signin.paste.cta')}
          onPress={() => { const r = parsePastedInvite(value, { allowedOrigins }); if (r) onToken(r.token); else setInvalid(true); }}
        />
      )}
    >
      <Title>{t('signin.use.title')}</Title>
      <Body>{t('signin.paste.body')}</Body>
      {look ? <Field testID="invite-link-input" value={value} label={t('signin.paste.label')} invalid={invalid} onChangeText={(v) => { setValue(v); setInvalid(false); }} /> : (
        <>
          <Body>{t('signin.paste.label')}</Body>
          <LinkField
            testID="invite-link-input" value={value} label={t('signin.paste.label')}
            onChangeText={(v) => { setValue(v); setInvalid(false); }}
          />
        </>
      )}
      {invalid ? <Banner error testID="invite-link-error">{t('signin.paste.invalid')}</Banner> : null}
      <Body muted>{t('signin.paste.none')}</Body>
    </Screen>
  );
}
