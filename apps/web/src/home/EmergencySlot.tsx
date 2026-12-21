import { useTranslation } from 'react-i18next';

/** S5-B3, STORY-073 AC5 and STORY-051 AC5: the Home entry "Emergency card", 56 high in Standard and 64 in Calm (OD-023). With no `onOpen` it draws nothing (the Home seam). */
export function EmergencySlot({ look = 'standard', onOpen }: { look?: 'standard' | 'calm'; onOpen?: () => void } = {}) {
  return onOpen ? <EmergencyButton look={look} onOpen={onOpen} /> : null;
}

function EmergencyButton({ look, onOpen }: { look: 'standard' | 'calm'; onOpen: () => void }) {
  const { t } = useTranslation();
  return <button type="button" className={look === 'calm' ? 'btn btn-outlined ec-home ec-home--calm' : 'btn btn-outlined ec-home'} data-testid="home-emergency" onClick={onOpen}>{t('emergency.whoseTitle')}</button>;
}
