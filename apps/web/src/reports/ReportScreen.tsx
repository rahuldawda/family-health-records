import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { contactName, valuesParts, type ReportScreenData, type ValuesPartKey } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import { PageTitle } from '../Heading.tsx';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { DocumentUpdateApp } from '../upload/DocumentUpdateApp.tsx';
import { Disclaimer } from '../look/Disclaimer.tsx';
import { Icon } from '../look/Icon.tsx';
import { More } from '../look/More.tsx';
import { PageTop } from '../look/PageTop.tsx';
import { PageEntries } from './PageEntries.tsx';
import { Spoken } from '../Spoken.tsx';
import './reports.css';

// in the Standard look only what the page does not show by itself: the rows and the button say how many are in Trends and how many wait (clinical decision of 2 January 2027)
const UNSEEN = ['noneReadPdf', 'notRead', 'notDrawn', 'noDate'] as const;
// between the two sentences of one notice
const SP = ' ';

export interface ReportScreenProps {
  report: ReportScreenData;
  status?: 'idle' | 'loading' | 'error' | 'offline' | 'gone' | 'opening' | 'openStarted' | 'openError' | 'openLimit';
  online?: boolean;
  look?: 'standard' | 'calm';
  /** Standard on a laptop (STORY-133): one top line, the values, and the paper beside them. */
  laptop?: boolean | undefined;
  onBack: () => void;
  /** "Download file": saves a copy from this page. */
  onOpen: () => void;
  onRetry: () => void;
  /** "Values in this report" (S5-B10): drawn around the values line; left out, the line stands alone. */
  values?: (line: ReactNode) => ReactNode;
  /** Opens one stored page (S5-B10): with it, each page has its own entry under "Pages". */
  onPage?: (pageNo: number) => void;
  /** "Check values": given only when values of this report wait and the reader may check them. It is then the filled button. */
  onCheck?: () => void;
}

/** What the app has of a report, in words: how many values were read, wait, are in Trends or cannot be shown. */
function useValuesLine(): (r: ReportScreenData, only?: readonly ValuesPartKey[]) => string {
  const { t } = useTranslation();
  const words: Record<ValuesPartKey, (count: number) => string> = {
    noneReadPdf: () => t('reports.report.valuesNonePdf'),
    notRead: () => t('reports.report.valuesNotRead'),
    read: (count) => t('reports.report.valuesRead', { count }),
    inTrends: (count) => t('reports.report.valuesAll', { count }),
    waiting: (count) => t('upload.values.waiting', { count }),
    notDrawn: (count) => t('reports.report.valuesNotDrawn', { count }),
    noDate: () => t('upload.values.noDate'),
  };
  return (r, only) => valuesParts(r.values, { isPdf: !r.photo, dated: !!r.documentDate }).filter((x) => !only || only.includes(x.key)).map((x) => words[x.key](x.n)).join(' ');
}

/**
 * DF-3 Report (S5-B9, S5-B10): the header, labels, "Added by", pages, the values and, on the web, "Download file". No edit and no page strip: each arrives in the PR that builds what it
 * opens (S5-A11, S6-B5). The data comes from core (`createReportScreen`); this draws it.
 */
export function ReportScreen(p: ReportScreenProps) {
  return p.laptop ? <LaptopReport {...p} /> : <PhoneReport {...p} />;
}

function PhoneReport(p: ReportScreenProps) {
  const { t } = useTranslation();
  const valuesLine = useValuesLine();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const back = <button type="button" className="btn btn-text btn-back" data-testid="report-back" onClick={p.onBack}>{t('common.back')}</button>;
  if (status === 'loading') return <main className="page report-screen">{back}<p role="status" data-testid="report-loading">{t('reports.report.loading')}</p></main>;
  if (status === 'gone') return <main className="page report-screen">{back}<p role="alert" data-testid="report-gone">{t('reports.report.gone')}</p></main>;
  if (status === 'error' || status === 'offline') {
    return (
      <main className="page report-screen">
        {back}
        {status === 'error' ? <div role="alert" data-testid="report-error"><p>{t('common.loadFailed')}</p></div> : <div role="status" data-testid="report-offline"><p><strong>{t('family.needsConnection')}</strong></p></div>}
        <button type="button" className="btn btn-primary" data-testid="report-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>
      </main>
    );
  }
  const r = p.report;
  const type = t(REPORT_TYPE_WORD_KEY[r.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const who = r.adder.kind === 'member' ? r.adder.name : r.adder.kind === 'you' ? t('reports.addedBy.you') : t('reports.addedBy.former');
  const title = <PageTitle testId="report-title" docTitle={t('reports.title')}>{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</PageTitle>;
  // STORY-057 AC5: a file of a version this build cannot read. The report's own title stays; the message, with its own Back, takes the report's place.
  if (r.updateApp) return <main className="page report-screen">{title}<DocumentUpdateApp onBack={p.onBack} look={p.look} /><DisclaimerFooter mode={p.look ?? 'standard'} /></main>;
  const lineText = valuesLine(r);
  // "Check values" stands directly under the line, above the list, however long the list is (DF-3 region 3)
  const valuesLineEl = (
    <>
      <p className="report-values" data-testid="report-values-line">{lineText}</p>
      {p.onCheck && !r.inTrash ? <button type="button" className="report-open" data-testid="report-check" onClick={p.onCheck}>{t('reports.report.checkValues')}</button> : null}
    </>
  );
  const removedLine = r.removedPages > 0 ? <p data-testid="report-removed-pages">{t('reports.report.removed', { count: r.removedPages })}</p> : null;
  // a report in Trash opens no page
  const entries = !!p.onPage && !r.inTrash && r.pages !== null && r.pages > 0;
  const opening = status === 'opening';
  const disabled = !online || opening;
  const askName = contactName(import.meta.env.VITE_PRIVACY_CONTACT_NAME);
  const ask = !r.mayChange ? null : askName ? t('changes.reportRemoveAskNamed', { name: askName }) : t('changes.reportRemoveAsk');
  return (
    <main className="page report-screen">
      {back}
      {title}
      <div className="report-head">
        {/* "Example Lab, Dr Example": the names say what they are; a screen reader hears the labels */}
        {r.lab || r.doctor ? (
          <p className="and-list">
            {r.lab ? <span data-testid="report-lab"><Spoken spoken={t('reports.report.lab', { name: r.lab })}>{r.lab}</Spoken></span> : null}
            {r.doctor ? <span data-testid="report-doctor"><Spoken spoken={t('reports.report.doctor', { name: r.doctor })}>{r.doctor}</Spoken></span> : null}
          </p>
        ) : null}
        <p data-testid="report-person">{t('reports.person', { name: r.personName })}</p>
        {/* STORY-122: the title says the type and the date; only a missing date is said again */}
        {date ? null : <p data-testid="report-date">{t('reports.report.dateNone')}</p>}
        {r.labels.includes('not_optimised') ? <p><span className="chip report-chip" data-testid="report-chip-not-optimised">{t('reports.report.notOptimised')}</span></p> : null}
        {r.labels.includes('not_optimised') ? <p className="note" data-testid="report-not-optimised-line">{t('reports.report.notOptimisedLine')}</p> : null}
        {r.handwritten ? <p><span className="chip report-chip report-chip--handwritten" data-testid="report-chip-handwritten">{t('reports.report.handwritten')}</span></p> : null}
        {entries ? null : removedLine}
        <p className="note report-added-by" data-testid="report-added-by">{t('reports.addedBy.line', { who, date: formatDate(r.addedOn) })}</p>
      </div>
      {entries ? (
        <section className="report-pages-section" aria-labelledby="report-pages-title">
          <h2 id="report-pages-title" data-testid="report-pages-title">{t('reports.pages.title')}</h2>
          <PageEntries documentId={r.id} pages={r.pages!} online={online} onPage={p.onPage!} />
          {removedLine}
        </section>
      ) : null}
      {p.values ? p.values(valuesLineEl) : valuesLineEl}
      {r.inTrash ? <p className="report-trash" data-testid="report-in-trash">{t('reports.report.inTrash', { count: r.inTrash.daysLeft })}</p> : (
        <>
          <button
            type="button" className={p.onCheck ? 'report-open report-open--outlined' : 'report-open'} data-testid="report-open" aria-disabled={disabled || undefined}
            aria-describedby={!online ? 'report-open-copy report-open-offline' : 'report-open-copy'} onClick={() => { if (!disabled) p.onOpen(); }}
          >
            {opening ? <span data-testid="report-opening" role="status">{t('reports.report.gettingWeb')}</span> : t('reports.report.openWeb')}
          </button>
          {!online ? <p className="note" id="report-open-offline" data-testid="report-open-offline">{t('family.needsConnection')}</p> : null}
          {status === 'openStarted' ? <p role="status" data-testid="report-open-started">{t('export.doneWhere')}</p> : null}
          {online && status === 'openError' ? <p role="alert" className="error-text" data-testid="report-open-error">{t('reports.report.getFailedWeb')}</p> : null}
          {online && status === 'openLimit' ? <p role="alert" className="error-text" data-testid="report-open-limit">{t('reports.report.openLimit')}</p> : null}
          <p className="note report-open-line"><span id="report-open-copy" data-testid="report-open-copy">{t('reports.report.copyNote')}</span> <span data-testid="report-open-note">{t('reports.report.openNoteWeb')}</span></p>
        </>
      )}
      {ask ? <p className="report-remove-ask" data-testid="report-remove-ask">{ask}</p> : null}
      <DisclaimerFooter mode={p.look ?? 'standard'} />
    </main>
  );
}

/** The report on a laptop: its name, whose it is and when in one line, what can be done at the end of it, and what is seldom needed under the three dots. */
function LaptopReport(p: ReportScreenProps) {
  const { t } = useTranslation();
  const valuesLine = useValuesLine();
  const online = p.online ?? true;
  const status = p.status ?? 'idle';
  const top = { onBack: p.onBack, backTestId: 'report-back' };
  if (status === 'loading' || status === 'gone' || status === 'error' || status === 'offline') {
    return (
      <>
        <PageTop {...top} heading={<PageTitle testId="report-title" docTitle={t('reports.title')} className="look-top__title">{t('reports.title')}</PageTitle>} />
        <main className="look-page">
          {status === 'loading' ? <p role="status" data-testid="report-loading">{t('reports.report.loading')}</p> : (
            <div className="look-center">
              {status === 'gone' ? <p className="look-state" role="alert" data-testid="report-gone">{t('reports.report.gone')}</p>
                : status === 'error' ? <p className="look-state look-state--error" role="alert" data-testid="report-error"><Icon name="circle-alert" />{t('common.loadFailed')}</p>
                  : <p className="look-state" role="status" data-testid="report-offline"><Icon name="wifi-off" />{t('family.needsConnection')}</p>}
              {status === 'gone' ? null : <button type="button" className="look-button look-button--line" data-testid="report-retry" onClick={p.onRetry}>{t('common.tryAgain')}</button>}
            </div>
          )}
        </main>
      </>
    );
  }
  const r = p.report;
  const type = t(REPORT_TYPE_WORD_KEY[r.type as keyof typeof REPORT_TYPE_WORD_KEY] ?? REPORT_TYPE_WORD_KEY.other);
  const date = r.documentDate ? formatDate(r.documentDate) : null;
  const where = [r.lab, r.doctor].filter((x): x is string => !!x).join(', ');
  const about = (
    <>
      <span className="look-top__note" data-testid="report-person">{t('look.report.about', { person: r.personName, date: date ?? t('reports.row.noDate') })}</span>
      {where ? <span className="look-note look-top__note" data-testid="report-lab">{where}</span> : null}
    </>
  );
  // the message has its own Back and takes the report's place (STORY-057 AC5)
  if (r.updateApp) return <><PageTop heading={<PageTitle testId="report-title" docTitle={t('reports.title')} className="look-top__title">{date ? t('reports.report.title', { type, date }) : t('reports.report.titleUndated', { type })}</PageTitle>} /><main className="look-page"><DocumentUpdateApp onBack={p.onBack} look="standard" /><Disclaimer /></main></>;
  const who = r.adder.kind === 'member' ? r.adder.name : r.adder.kind === 'you' ? t('reports.addedBy.you') : t('reports.addedBy.former');
  const askName = contactName(import.meta.env.VITE_PRIVACY_CONTACT_NAME);
  const opening = status === 'opening';
  const disabled = !online || opening;
  const unseen = valuesLine(r, UNSEEN);
  const lineText = unseen || valuesLine(r); // never nothing where a report has no value to list
  const actions = (
    <>
      {p.onCheck && !r.inTrash ? <button type="button" className="look-button look-button--text" data-testid="report-check" onClick={p.onCheck}>{t('review.card.count', { count: r.values.waiting })}<Icon name="chevron-right" small /></button>
        // who may not check them, and a report in Trash: the same words without a way
        : r.values.waiting > 0 ? <span className="look-top__note" data-testid="report-to-check">{t('review.card.count', { count: r.values.waiting })}</span> : null}
      {r.inTrash ? null : (
        <button type="button" className="look-button look-button--text" data-testid="report-open" aria-disabled={disabled || undefined} aria-describedby={online ? undefined : 'report-open-offline'} onClick={() => { if (!disabled) p.onOpen(); }}>
          <Icon name="download" />{opening ? <span data-testid="report-opening" role="status">{t('reports.report.gettingWeb')}</span> : t('look.report.download')}
        </button>
      )}
      <More testId="report-more">
        <p data-testid="report-added-by">{t('reports.addedBy.line', { who, person: r.personName, date: formatDate(r.addedOn) })}</p>
        {unseen ? <p data-testid="report-values-line">{unseen}</p> : null}
        {r.handwritten ? <p data-testid="report-chip-handwritten">{t('reports.report.handwritten')}</p> : null}
        {r.removedPages > 0 ? <p data-testid="report-removed-pages">{t('reports.report.removed', { count: r.removedPages })}</p> : null}
        {r.labels.includes('not_optimised') ? <p data-testid="report-not-optimised-line">{t('reports.report.notOptimisedLine')}</p> : null}
        {r.mayChange ? <p data-testid="report-remove-ask">{askName ? t('changes.reportRemoveAskNamed', { name: askName }) : t('changes.reportRemoveAsk')}</p> : null}
      </More>
    </>
  );
  const notice = r.inTrash ? <p className="look-notice" data-testid="report-in-trash">{t('reports.report.inTrash', { count: r.inTrash.daysLeft })}</p>
    : !online ? <p className="look-notice" id="report-open-offline" role="status" data-testid="report-open-offline"><Icon name="wifi-off" />{t('family.needsConnection')}</p>
    : status === 'openStarted' ? <p className="look-notice" role="status"><span><span data-testid="report-open-started">{t('export.doneWhere')}</span>{SP}<span data-testid="report-open-copy">{t('reports.report.copyNote')}</span></span></p>
      : online && status === 'openError' ? <p className="look-notice look-state--error" role="alert" data-testid="report-open-error"><Icon name="circle-alert" />{t('reports.report.getFailedWeb')}</p>
        : online && status === 'openLimit' ? <p className="look-notice look-state--error" role="alert" data-testid="report-open-limit"><Icon name="circle-alert" />{t('reports.report.openLimit')}</p> : null;
  const line = <p className="look-none" data-testid="report-values-none">{lineText}</p>;
  return (
    <>
      <PageTop {...top} heading={<PageTitle testId="report-title" docTitle={t('reports.title')} className="look-top__title">{type}</PageTitle>} actions={actions}>{about}</PageTop>
      <main className="look-page">
        {notice}
        {p.values ? p.values(line) : line}
        <Disclaimer />
      </main>
    </>
  );
}
