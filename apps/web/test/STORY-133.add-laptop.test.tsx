// STORY-133 (web): "Add a report" and the check before saving on a laptop. Drawn to text; made-up values.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { createPictures } from '../src/review/pictures.ts';
import { LaptopAdd } from '../src/upload/LaptopAdd.tsx';
import { UploadReview } from '../src/upload/UploadReview.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};
const drop = { onDragOver: noop, onDragLeave: noop, onDrop: noop };
const review = (o: Partial<Parameters<typeof UploadReview>[0]> = {}) => draw(
  <UploadReview
    person="Asha Rao" result={{ kind: 'same_size', beforeBytes: 2000, afterBytes: 2000, keptPages: 3, removedPages: 0 }} online saving={false} failed={false} onSave={noop} onCancel={noop}
    suggestions={{ type: 'lab_report', date: '2026-12-12', lab: 'Sample Path Labs', doctor: '', namedId: null } as never} people={[{ id: 'a', name: 'Asha Rao', isYou: true }]} personId="a" onlyId={null} today="2026-12-19" {...o}
  />,
);

describe('STORY-133 Add a report on a laptop (web)', () => {
  it('STORY-133 AC21 one place to drop a file, one filled button, and what happens to photos', () => {
    const html = draw(<LaptopAdd onFile={noop} onClose={noop} over={false} notice={null} drop={drop} />);
    expect(text(html)).toBe('Add a report Drop a file here Choose a file Choose photos PDF, or photos. Photos are saved, not read yet. Cancel');
    expect(html.match(/look-button--fill/g)).toHaveLength(1); expect(html).toContain('accept="application/pdf,image/jpeg,image/png,image/webp"');
  });
  it('STORY-133 AC21 two files at once: the page says why nothing happened', () => {
    expect(draw(<LaptopAdd onFile={noop} onClose={noop} over={false} notice="Drop one file at a time." drop={drop} />)).toMatch(/role="status"[^>]*>Drop one file at a time\.</);
  });
  it('STORY-133 AC22 the check has every field of the phone, and the file beside them', () => {
    const paper = review({ laptop: true, paper: new Uint8Array([1]) });
    for (const id of ['upload-person-line', 'upload-person-change', 'upload-type-chip', 'upload-type-change', 'upload-date-day', 'upload-lab', 'upload-doctor', 'upload-save', 'upload-cancel']) { expect(paper, id).toContain(`data-testid="${id}"`); expect(review(), id).toContain(`data-testid="${id}"`); }
    expect(paper).toContain('data-testid="upload-paper"'); expect(text(paper)).toContain('1 of 3');
    expect(review()).not.toContain('upload-paper'); expect(review({ laptop: true, paper: null })).not.toContain('upload-paper');
    expect(paper.match(/<h1/g)).toHaveLength(1); expect(paper.match(/<main/g)).toHaveLength(1);
  });
  it('STORY-133 AC22 the file is drawn from memory: nothing is asked of the server for it', async () => {
    const asked: string[] = [];
    const api = { sign: async () => { asked.push('sign'); return { ok: false, code: 'failed' }; } };
    const pictures = createPictures(api as never, async () => { asked.push('token'); return 't'; }, new Uint8Array([1, 2, 3]));
    await expect(pictures.wholePage('file', 1, null)).rejects.toThrow(); // no canvas in this test
    expect(asked).toEqual([]); pictures.dispose();
  });
});
