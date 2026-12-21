import { useTranslation } from 'react-i18next';

export interface AddReportFabProps { canAdd?: boolean; onOpen?: () => void; look?: 'standard' | 'calm' }

function AddReportButton({ onOpen, look }: { onOpen: () => void; look: 'standard' | 'calm' }) {
  const { t } = useTranslation();
  return <button type="button" className={look === 'calm' ? 'btn btn-outlined upload-open upload-open--calm' : 'btn btn-primary upload-open'} data-testid="add-report" onClick={onOpen}>{t('upload.open')}</button>;
}

/** The way into "Add a report" (S5-A6, STORY-001). Nothing is drawn unless the person may add a report (a viewer gets no button at all, not a grey one) and the host passes what to open. A plain function that uses no hook itself, so the Home seam test can call it with no props. */
export function AddReportFab({ canAdd = false, onOpen, look = 'standard' }: AddReportFabProps = {}) {
  if (!canAdd || !onOpen) return null;
  return <AddReportButton onOpen={onOpen} look={look} />;
}
