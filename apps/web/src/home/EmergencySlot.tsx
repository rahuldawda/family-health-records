import { useTranslation } from 'react-i18next';
import { CardSign } from '../look/CardSign.tsx';
import { Engraved } from '../look/Engraved.tsx';

/** S5-B3, STORY-073 AC5 and STORY-051 AC5: the Home entry "Emergency card", 56 high in Standard and 64 in Calm (OD-023). With no `onOpen` it draws nothing (the Home seam). */
export function EmergencySlot({ look = 'standard', onOpen, testId = 'home-emergency' }: { look?: 'standard' | 'calm' | 'laptop' | 'corner'; onOpen?: () => void; /** The id of the button: `disclaimer-emergency` on the disclaimer step (S5-B5). */ testId?: string } = {}) {
  return onOpen ? <EmergencyButton look={look} onOpen={onOpen} testId={testId} /> : null;
}

function EmergencyButton({ look, onOpen, testId }: { look: 'standard' | 'calm' | 'laptop' | 'corner'; onOpen: () => void; testId: string }) {
  const { t } = useTranslation();
  if (look === 'laptop') return <button type="button" className="look-button look-button--text" data-testid={testId} onClick={onOpen}><CardSign />{t('emergency.whoseTitle')}</button>;
  // the card itself, small, in the corner of Home on a phone (components.md section 6)
  if (look === 'corner') return <button type="button" className="look-corner" data-testid={testId} onClick={onOpen}><Engraved width={92} height={56} cx={86} cy={50} r={26} kind="corner" /><span>{t('emergency.whoseTitle')}</span></button>;
  // Calm: the card itself, as wide as the page (OD-068)
  if (look === 'calm') return <button type="button" className="btn ec-home ec-home--calm" data-testid={testId} onClick={onOpen}><Engraved width={150} height={64} cx={90} cy={32} r={66} kind="corner" /><span>{t('emergency.whoseTitle')}</span></button>;
  return <button type="button" className="btn btn-outlined ec-home" data-testid={testId} onClick={onOpen}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z" fill="currentColor" /></svg>{t('emergency.whoseTitle')}</button>;
}
