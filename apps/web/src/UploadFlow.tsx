import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';
import { processFile, type Refusal } from './engines/pipeline.ts';

// S5-A3: the smallest "add a report" flow that runs a picked PDF through the two engine workers (STORY-001 AC9 and AC10, STORY-006 AC8): choose a file (UP-1), who is it for (UP-2), getting ready (UP-6),
// then either the check screen (UP-7) or a plain refusal. Saving, people, types, suggestions and photos arrive with S5-A6; here the person is "me" and nothing is stored or uploaded.
type Phase = { k: 'closed' } | { k: 'choose' } | { k: 'person' } | { k: 'working' } | { k: 'ready'; pages: number } | { k: 'refused'; reason: Refusal };

function RefusalText({ reason }: { reason: Refusal }) {
  const { t } = useTranslation();
  switch (reason) {
    case 'encrypted': return <>{t('upload.refused.encrypted')}</>;
    case 'unreadable': return <>{t('upload.refused.unreadable')}</>;
    case 'too_many_pages': return <>{t('upload.refused.too_many_pages')}</>;
    case 'too_many_objects': return <>{t('upload.refused.too_many_objects')}</>;
    case 'too_large': return <>{t('upload.refused.too_large')}</>;
    case 'timeout': return <>{t('upload.refused.timeout')}</>;
    case 'verification_failed': return <>{t('upload.refused.verification_failed')}</>;
    default: return <>{t('upload.refused.bad_pages')}</>;
  }
}

export function UploadFlow() {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ k: 'closed' });
  const [own, setOwn] = useState(false);
  const file = useRef<File | null>(null);

  const run = async (): Promise<void> => {
    const f = file.current;
    if (!f) return;
    if (f.size > DEFAULT_LIMITS.maxInputBytes) { file.current = null; setPhase({ k: 'refused', reason: 'too_large' }); return; } // before the whole file is read into memory
    setPhase({ k: 'working' });
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await f.arrayBuffer()); } catch { setPhase({ k: 'refused', reason: 'unreadable' }); return; }
    const r = await processFile(bytes);
    file.current = null;
    setPhase(r.ok ? { k: 'ready', pages: r.pageCount } : { k: 'refused', reason: r.reason });
  };
  const close = (): void => { file.current = null; setOwn(false); setPhase({ k: 'closed' }); };

  return (
    <section className="upload" aria-label={t('upload.open')}>
      <button type="button" className="btn btn-primary" data-testid="upload-open" onClick={() => { setOwn(false); setPhase({ k: 'choose' }); }}>{t('upload.open')}</button>
      {phase.k === 'choose' ? (
        <div data-testid="upload-choose">
          <h2>{t('upload.chooseTitle')}</h2>
          <label className="btn btn-outlined">
            {t('upload.chooseFile')}
            <input
              type="file" multiple className="visually-hidden" data-testid="upload-file-input" accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) { file.current = f; setPhase({ k: 'person' }); } e.target.value = ''; }}
            />
          </label>
          <p className="note">{t('upload.chooseHint')}</p>
        </div>
      ) : null}
      {phase.k === 'person' ? (
        <div data-testid="upload-person-screen" role="group" aria-labelledby="upload-person-title">
          <h2 id="upload-person-title">{t('upload.personTitle')}</h2>
          <label><input type="radio" name="upload-person" data-testid="upload-person-own" checked={own} onChange={() => setOwn(true)} /> {t('upload.personOwn')}</label>
          <button type="button" className="btn btn-primary" data-testid="upload-person-continue" aria-disabled={!own} onClick={() => { if (own) void run(); }}>{t('upload.personContinue')}</button>
        </div>
      ) : null}
      {phase.k === 'working' ? <p role="status" data-testid="upload-working">{t('upload.working')}</p> : null}
      {phase.k === 'ready' ? (
        <div data-testid="upload-ready">
          <h2>{t('upload.readyTitle')}</h2>
          <p>{t('upload.readyPages', { count: phase.pages })}</p>
          <button type="button" className="btn btn-text" data-testid="upload-close" onClick={close}>{t('upload.close')}</button>
        </div>
      ) : null}
      {phase.k === 'refused' ? (
        <div data-testid="upload-refused" data-reason={phase.reason} role="alert">
          <h2>{t('upload.refusedTitle')}</h2>
          <p><RefusalText reason={phase.reason} /></p>
          <button type="button" className="btn btn-text" data-testid="upload-close" onClick={close}>{t('upload.close')}</button>
        </div>
      ) : null}
    </section>
  );
}
