import { useTranslation } from 'react-i18next';
import { PageTitle } from './Heading.tsx';
import { InviteLinkField } from './InviteLinkField.tsx';
import { Outside } from './look/Outside.tsx';

/** SI-4. No request-an-invite and no sign-up path: nothing else is offered. */
export function InviteOnlyScreen({ onBack, onUseInviteLink }: { onBack: () => void; onUseInviteLink: (value: string) => boolean | void }) {
  const { t } = useTranslation();
  return (
    <Outside card={false}>
      <PageTitle className="look-line look-line--small" testId="invite-only-title">{t('signin.inviteOnly.title')}</PageTitle>
      <p>{t('signin.inviteOnly.body')}</p>
      <p>{t('signin.inviteOnly.saved')}</p>
      <InviteLinkField onUseInviteLink={onUseInviteLink} asked />
      <button type="button" className="look-button look-button--ink" data-testid="invite-only-back" onClick={onBack}>{t('common.back')}</button>
    </Outside>
  );
}
