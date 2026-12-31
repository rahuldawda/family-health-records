import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { reportRow, todayInIndia, type ActivityDocumentView } from '@fhr/core';
import { REPORT_A_REPORT_KEY, REPORT_SENTENCE_KEY, REPORT_TYPE_PHRASE_KEY } from '@fhr/ui';
import { formatDate } from '@fhr/i18n';
import { PageTitle } from './Heading.tsx';
import { onLinkClick } from './router.ts';
import { RowChevron } from './RowChevron.tsx';
import { rememberFocus, restoreFocus } from './reports/focus.ts';
import './reports/reports.css';

// Decorative marks; the words beside them carry the meaning.
const CROSS = '\u2715 ';

export type ActivityActor = { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' };
export type ActivitySubject = { name: string } | { hidden: true } | null;
export interface ActivityEntry {
  id: string; at: string; action: string; actor: ActivityActor; subject?: ActivitySubject; role?: 'owner' | 'caregiver' | 'member' | 'viewer';
  /** Set only on an entry that names a report (S5-B9): the report as the reader can read it now. The person is `subject`. */
  document?: ActivityDocumentView;
  /** The actor's own emergency card. */
  own?: true;
}
export interface ActivityScreenProps {
  /** Labelled Back, for a screen that is not a tab root. */
  onBack?: () => void;
  entries: ActivityEntry[];
  status?: 'idle' | 'loading' | 'error' | 'offline';
  hasMore?: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  /** Opens the report an entry names (S5-B9). Without it the link goes to the report's address itself. */
  onOpenReport?: (documentId: string, entryId: string) => void;
}

/** SC-4 Activity (STORY-071): newest first, who did what, with the date. The caller looks the names up; this shows what it is given. A row about a report that still exists is a link to it; one whose report is in Trash or purged says "Deleted" (S5-B9). */
export function ActivityScreen(p: ActivityScreenProps) {
  const { t } = useTranslation();
  const status = p.status ?? 'idle';
  const sorted = [...p.entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const sentence = (e: ActivityEntry): string => {
    const actor = e.actor.kind === 'member' ? e.actor.name : e.actor.kind === 'former' ? t('activity.former') : t('activity.system');
    const subject = e.subject && 'name' in e.subject ? e.subject.name : t('activity.someone');
    if (e.action === 'invite') return t('activity.invite', { actor });
    if (e.action === 'join') return t('activity.join', { actor });
    if (e.action === 'consent_withdraw') return t('activity.consentWithdraw', { actor });
    if (e.action === 'consent_undo') return t('activity.consentUndo', { actor });
    if (e.action === 'emergency_edit') return e.own ? t('activity.emergencySavedOwn', { actor }) : t('activity.emergencySaved', { actor, name: subject });
    if (e.action === 'export') return t('activity.export', { actor }); // written before the file is made, so it says "started" (STORY-087)
    if (e.action === 'export_saved') return t('activity.exportSaved', { actor });
    if (e.action === 'handover') return t('activity.handover', { actor });
    if (e.action === 'leave') return t('activity.leave', { actor });
    if (e.action === 'remove') return t('activity.remove', { actor });
    if (e.action === 'role_change' && e.role) {
      return { owner: t('activity.role.owner', { actor, name: subject }), caregiver: t('activity.role.caregiver', { actor, name: subject }), member: t('activity.role.member', { actor, name: subject }), viewer: t('activity.role.viewer', { actor, name: subject }) }[e.role];
    }
    return t('activity.other', { actor });
  };
  const actorOf = (e: ActivityEntry): string => (e.actor.kind === 'member' ? e.actor.name : e.actor.kind === 'former' ? t('activity.former') : t('activity.system'));
  const reportEntry = (e: ActivityEntry, doc: ActivityDocumentView) => {
    const person = e.subject && 'name' in e.subject ? e.subject.name : null;
    const row = reportRow({ action: e.action, documentId: doc.id, at: e.at, actor: e.actor }, { docs: doc.state === 'present' && doc.type ? { [doc.id]: { type: doc.type, inTrash: false } } : {}, personName: person });
    const type = row.typeKey ? t(REPORT_TYPE_PHRASE_KEY[row.typeKey]) : t(REPORT_A_REPORT_KEY);
    const r = { link: row.link, text: row.sentence === 'other' ? t('activity.other', { actor: actorOf(e) }) : t(REPORT_SENTENCE_KEY[row.sentence], { actor: actorOf(e), type, person: person ?? t('activity.someone') }) };
    const date = formatDate(todayInIndia(new Date(e.at)));
    const path = `/reports/${doc.id}`;
    if (r.link === 'report') {
      return (
        <li key={e.id} className="person-row" data-testid={`activity-entry-${e.id}`}>
          <a className="activity-link" href={path} data-testid={`activity-link-${e.id}`} onClick={(ev) => { rememberFocus(`activity-link-${e.id}`); if (p.onOpenReport) { ev.preventDefault(); p.onOpenReport(doc.id, e.id); } else onLinkClick(path)(ev); }}>{r.text}</a> <span className="note activity-date">{date}</span>
          <RowChevron />
        </li>
      );
    }
    return (
      <li key={e.id} className="person-row" data-testid={`activity-entry-${e.id}`}>
        <span>{r.text}</span> <span className="note activity-date">{date}</span>
        {r.link === 'deleted' ? <> <span className="chip activity-deleted" data-testid={`activity-deleted-${e.id}`}><span aria-hidden="true">{CROSS}</span>{t('activity.deleted')}</span></> : null}
      </li>
    );
  };
  // Back from a report: focus returns to the row's link once the entries are on the page.
  useEffect(() => { if (status === 'idle' && sorted.length > 0) restoreFocus(); }, [status, sorted.length]);
  return (
    <main className="page">
      {p.onBack ? <button type="button" className="btn btn-text btn-back" onClick={p.onBack}>{t('common.back')}</button> : null}
      <PageTitle testId={status === 'loading' ? undefined : 'activity-title'}>{t('activity.title')}</PageTitle>
      {status === 'loading' ? <p className="note">{t('common.loading')}</p> : null}
      {status === 'offline' ? <p className="note" role="status">{t('activity.offline')}</p> : null}
      {status === 'error' ? <button type="button" className="btn btn-outlined" data-testid="activity-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button> : null}
      {status === 'idle' && sorted.length === 0 ? <p className="note" data-testid="activity-empty">{t('activity.empty')}</p> : null}
      {status === 'idle' || status === 'loading' ? (
        <ul className="rows">
          {sorted.map((e) => e.document ? reportEntry(e, e.document) : (
            <li key={e.id} className="person-row" data-testid={`activity-entry-${e.id}`}>
              <span>{sentence(e)}</span> <span className="note activity-date">{formatDate(todayInIndia(new Date(e.at)))}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {p.hasMore ? <button type="button" className="btn btn-outlined" data-testid="activity-more" onClick={p.onLoadMore}>{t('activity.more')}</button> : null}
      <p className="note" data-testid="activity-footer">{t('activity.footer')}</p>
    </main>
  );
}
