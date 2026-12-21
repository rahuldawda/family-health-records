import { useTranslation } from 'react-i18next';
import type { EntryRow } from '@fhr/core';
import { PageTitle } from '../Heading.tsx';

/** EC-1 "Whose card?" on the web (STORY-051 AC5): a list of links, own person first, with "(you)" and the age. The web has no offline copy, so no row is ever "Available when online". */
export function WhoseCard({ rows, look: _look, onOpen }: { rows: EntryRow[]; look: 'standard' | 'calm'; onOpen: (profileId: string) => void }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageTitle testId="ec-whose-title">{t('emergency.whoseTitle')}</PageTitle>
      <ul className="list" data-testid="ec-whose" style={{ listStyle: 'none', padding: 0 }}>
        {rows.map((r) => (
          <li key={r.profileId}>
            <a className="ec-person" data-testid={`ec-person-${r.profileId}`} href={`/emergency/${encodeURIComponent(r.profileId)}`} onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); onOpen(r.profileId); } }}>
              <span className="ec-person-name">{[r.name, r.isYou ? t('family.list.you') : ''].filter(Boolean).join(' ')}</span>
              <span>{t('family.list.age', { age: r.age ?? '' })}</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
