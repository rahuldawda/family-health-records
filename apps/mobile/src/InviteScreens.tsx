import { TextInput } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parsePastedInvite, scanInvite, type QrScannerPort } from '@fhr/core';
import { Banner, BackButton, Body, Button, Screen, Title, useColors } from './kit.tsx';
import { radius, space, type } from '@fhr/ui';

export interface InvitePreview { familyName: string; inviterFirstName: string; memberCount: number }

/** SI-2 You are invited. Only family name, inviter's first name and the count are shown; "Join" starts consent, not Google. */
export function InviteScreen(p: { preview: InvitePreview | null; loading?: boolean; failed?: boolean; error?: 'offline' | 'failed' | null; onJoin: () => void; onNotNow: () => void; onRetry: () => void }) {
  const { t } = useTranslation();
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
      <Title>{t('signin.invite.title')}</Title>
      {p.preview ? (
        <Body testID="invite-preview">{t('signin.invite.body', { inviter: p.preview.inviterFirstName, family: p.preview.familyName })} {t('signin.invite.people', { count: p.preview.memberCount })}</Body>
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
      <Title testID="invite-problem" error>{title}</Title>
      {kind === 'member' ? null : <Body>{t('signin.problem.ask')}</Body>}
      {kind === 'used' ? <Body testID="invite-problem-joined">{t('signin.problem.usedJoined')}</Body> : null}
    </Screen>
  );
}

/** SI-10: scan the QR code or paste the link; both end the same way. The caller passes allowedInviteOrigins(...) from invite-origins.ts, and the phone's scanner. */
export function UseInviteScreen({ allowedOrigins, onToken, onBack, scanner }: { allowedOrigins: string[]; onToken: (token: string) => void; onBack: () => void; scanner?: QrScannerPort }) {
  const { t } = useTranslation();
  const c = useColors();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProblem, setScanProblem] = useState<'not_invite' | 'unavailable' | null>(null);
  const scan = async (port: QrScannerPort) => {
    setScanning(true); setScanProblem(null); setInvalid(false);
    const r = await scanInvite(port, { allowedOrigins });
    setScanning(false);
    if (r.kind === 'invite') onToken(r.token);
    else if (r.kind !== 'cancelled') setScanProblem(r.kind);
  };
  return (
    <Screen
      header={<BackButton testID="use-invite-back" onPress={onBack} />}
      footer={(
        <Button
          kind={scanner ? 'outlined' : 'primary'} testID="invite-link-use" label={t('signin.paste.cta')}
          onPress={() => { const r = parsePastedInvite(value, { allowedOrigins }); if (r) onToken(r.token); else setInvalid(true); }}
        />
      )}
    >
      <Title>{t('signin.use.title')}</Title>
      {scanner ? <Button kind="primary" testID="invite-scan-qr" label={t('signin.scan.cta')} disabled={scanning} onPress={() => { void scan(scanner); }} /> : null}
      {scanProblem ? <Banner error testID="invite-scan-error">{scanProblem === 'not_invite' ? t('signin.scan.notInvite') : t('signin.scan.unavailable')}</Banner> : null}
      <Body>{t('signin.paste.body')}</Body>
      <Body>{t('signin.paste.label')}</Body>
      <TextInput
        testID="invite-link-input" value={value} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('signin.paste.label')}
        onChangeText={(v) => { setValue(v); setInvalid(false); setScanProblem(null); }}
        style={{ minHeight: 56, padding: space[3], borderWidth: 2, borderColor: c.outline, borderRadius: radius.sm, fontSize: type.body.size, color: c.onSurface, backgroundColor: c.surface }}
      />
      {invalid ? <Banner error testID="invite-link-error">{t('signin.paste.invalid')}</Banner> : null}
      <Body muted>{t('signin.paste.none')}</Body>
    </Screen>
  );
}
