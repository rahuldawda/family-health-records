import { useTranslation } from 'react-i18next';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';

export interface UploadPerson { id: string; name: string; isYou?: boolean; /** A child still waiting for the owner: reports cannot be added yet. */ waiting?: boolean; /** Consent withdrawn: never listed, compared or named. */ withdrawn?: boolean }
export interface UploadPersonProps { people: UploadPerson[]; /** The only person a member may choose, when the role is member; null for owner and caregiver (anyone). */
  onlyId: string | null; chosen: string | null; look?: 'standard' | 'calm'; onChoose: (id: string) => void; onContinue: () => void; onCancel: () => void }

/** UP-2 Who is this for? Radio rows: owner and caregiver may choose anyone, a member only themselves (the others are listed, disabled, with the reason). */
export function UploadPersonScreen(p: UploadPersonProps) {
  const { t } = useTranslation();
  const calm = p.look === 'calm';
  const limited = p.onlyId !== null;
  return (
    <main className="page upload-page" data-testid="upload-person-screen">
      <PageHead><PageTitle testId="upload-person-title">{t('upload.personTitle')}</PageTitle></PageHead>
      <div className="upload-people" role="radiogroup" aria-label={t('upload.personTitle')}>
        {p.people.map((x) => {
          const off = x.waiting === true || (limited && x.id !== p.onlyId);
          return (
            <div key={x.id}>
              <label className="upload-person">
                <input type="radio" name="upload-person" data-testid={`upload-person-${x.id}`} checked={p.chosen === x.id} disabled={off} onChange={() => p.onChoose(x.id)} />
                <span className="upload-person-text"><strong>{x.name}{x.isYou ? <> {t('family.list.you')}</> : null}</strong>{x.waiting ? <span className="note">{t('upload.personNeedsConsent')}</span> : null}</span>
              </label>
            </div>
          );
        })}
      </div>
      {limited ? <p className="note">{t('upload.personOnlyYou')}</p> : null}
      <button type="button" className={calm ? 'btn btn-primary upload-save upload-save--calm' : 'btn btn-primary upload-save'} data-testid="upload-continue" aria-disabled={p.chosen === null ? true : undefined} onClick={() => { if (p.chosen !== null) p.onContinue(); }}>{t('upload.personContinue')}</button>
      <button type="button" className={calm ? 'btn btn-text upload-text-button upload-text-button--calm' : 'btn btn-text upload-text-button'} data-testid="upload-cancel" onClick={p.onCancel}>{t('upload.cancel')}</button>
    </main>
  );
}
