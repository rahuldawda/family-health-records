import { useTranslation } from 'react-i18next';
import type { EntryRow } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';
import { PageHead } from '../look/PageTop.tsx';
import { RowChevron } from '../RowChevron.tsx';

/** EC-1 "Whose card?" on the web (STORY-051 AC5): a list of links, own person first, with "(you)" and the age when it is known. The web has no offline copy, so no row is ever "Available when online". In Calm the names use the Calm type
 *  and each row has the initial in a circle (hidden from screen readers). */
export function WhoseCard({ rows, look, onOpen, onBack }: { rows: EntryRow[]; look: 'standard' | 'calm'; onOpen: (profileId: string) => void; onBack?: () => void }) {
  const { t } = useTranslation();
  return (
    <main className={look === 'calm' ? 'page ec-whose--calm' : 'page'}>
      <PageHead onBack={onBack} backTestId="ec-back"><PageTitle className="page-title page-title--long" testId="ec-whose-title">{t('emergency.whoseTitle')}</PageTitle></PageHead>
      <ul className="list ec-people" data-testid="ec-whose" style={{ listStyle: 'none', padding: 0 }}>
        {rows.map((r) => (
          <li key={r.profileId}>
            <a className="ec-person" data-testid={`ec-person-${r.profileId}`} href={`/emergency/${encodeURIComponent(r.profileId)}`} onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); onOpen(r.profileId); } }}>
              {look === 'calm' ? <span className="ec-initial" aria-hidden="true">{r.name.trim().charAt(0).toUpperCase()}</span> : null}
              <span className="ec-person-text">
                <span className="ec-person-name">{[r.name, r.isYou ? t('family.list.you') : ''].filter(Boolean).join(' ')}</span>
                {r.age !== null ? <span>{t('family.list.age', { age: r.age })}</span> : null}
              </span>
              {look === 'calm' ? null : <RowChevron />}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
