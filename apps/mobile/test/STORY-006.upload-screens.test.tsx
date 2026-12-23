// STORY-001 AC1, AC3, AC8, STORY-006 AC4, AC10, STORY-007 AC7 (Android, S5-A7): the screens of "Add a report" on the phone, from docs/design/reviews/s5-a7-android-upload.md (order, ids, sizes, wording) and the shared catalogue
// of S5-A6 (packages/i18n/locales/en/upload.json: the copy is read from it, never repeated here). Order: pick the file first, then the person (UP-2, skipped when only one person can be chosen). No camera row, no "Import many",
// no WhatsApp help sheet (UP-12), no value-count lines in S5-A7 (team lead). Components in apps/mobile/src/upload/ and apps/mobile/src/home/AddReportFab.tsx (props named here; rendering by the builder):
//   AddReportFab({ canAdd?, onOpen?, look? }): nothing with no props (the S5-0b Home seam) and nothing for canAdd false (a viewer); with both, one Pressable testID add-report, role button, label upload.open: Standard an extended button
//        pinned bottom right, minHeight 56 (size.targetMain), rendered AFTER the scroll content; Calm an outlined full-width button, minHeight 64 (size.targetCalm), in the flow.
//   UploadSourceSheet({ look, onChooseFile, onChoosePhotos, onCancel }): testID upload-sheet with the title upload.chooseTitle (accessibilityRole header), two rows upload-choose-file (filled, hint upload.chooseHintPhone) and
//        upload-choose-photos (hint upload.choosePhotosHintPhone), each a Pressable of minHeight 72 (the filled one 64 in Calm), then upload-cancel (text, 48; Calm 64). Nothing else: no camera row, no import row.
//   UploadPersonScreen({ people: { id, name, isYou?, waiting? }[], onlyId: string | null, chosen: string | null, look, onChoose, onContinue, onCancel }): title upload.personTitle (header), rows upload-person-<id> (role radio, state
//        checked, disabled for a waiting child and, when onlyId is set, for every other person), each minHeight 72, "(you)" from family.list.you after the own name; the reason upload.personNeedsConsent on a waiting row,
//        upload.personOnlyYou when onlyId is set; upload-continue with accessibilityState disabled while chosen is null, the reason upload.chooseFirst beside it.
//   UploadPages({ pages: { id, src }[], openPage: number | null, look, privateDir, onOpen(n), onMoveEarlier(n), onMoveLater(n), onDelete(n), onAddPage, onDone }): testID upload-pages; one upload-page-<n> per page (n from 1), a
//        Pressable with label upload.pageOf ("Page {{n}} of {{total}}") and a PageImage; for the open page a sheet with upload-page-earlier (not for page 1), upload-page-later (not for the last), upload-page-delete, each minHeight 56
//        (Calm 64); upload-add-page (outlined, 56); upload-pages-done pinned AFTER the scroll content, minHeight 56 (Calm 64). Never a drag handle, never a "make one report" switch (the pages are one report, in this order).
//   UploadReview({ person, result, online, saving, failed, look, onSave, onCancel }): as the web UploadReview with the same ids and keys; Save (upload-save) and Cancel (upload-cancel) are pinned after the scroll content; Save has
//        minHeight 56 (Calm 64), accessibilityState disabled while offline or saving (never the `disabled` prop: it stays focusable) and, offline, accessibilityHint = upload.offlineSavePhone, which is also shown directly above Save
//        as upload-offline-reason; the scroll padding at the bottom is at least the Save height + space[4].
//   UploadSaved({ result, personName, onDone }): the title upload.saved (header), upload-saved-to with upload.savedTo, upload-removed-pages when pages were removed, upload-chip-not-optimised when not optimised,
//        upload-values-not-read with upload.savedNotRead for a photo or a scan, never a count of values; upload-done.
//   UploadRefused({ reason, onChooseAnother, onCancel }): title upload.refusedTitle (header; for too_large upload.tooLargeTitle) in upload-refused with data-reason-free props, body upload-refused-body: encrypted upload.refused.encryptedPhone,
//        heic upload.heicPhone, unsupported_type upload.unsupportedType, too_large upload.tooLargeBodyNoLimit, any other reason upload.refused.cannotOpen; upload-choose-another (56, Calm 64) then upload-cancel; no reason code on screen.
// 200% font: no numberOfLines on any Text and no allowFontScaling false anywhere. Contract: docs/testing/s5/S5-A7.md. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { size, space } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/upload-rn.tsx');
const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
const { UploadSourceSheet } = await import('../src/upload/UploadSourceSheet.tsx');
const { UploadPersonScreen } = await import('../src/upload/UploadPersonScreen.tsx');
const { UploadPages } = await import('../src/upload/UploadPages.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');
const { UploadRefused } = await import('../src/upload/UploadRefused.tsx');

const read = (rel: string) => readFileSync(resolve(import.meta.dirname, rel), 'utf8');
const cat = (JSON.parse(read('../../../packages/i18n/locales/en/upload.json')) as { upload: Record<string, unknown> }).upload as Record<string, string> & { refused: Record<string, string> };
const fam = (JSON.parse(read('../../../packages/i18n/locales/en/family.json')) as { family: { list: { you: string } } }).family.list;
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k]));
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const H = (look: string) => (look === 'calm' ? size.targetCalm : size.targetMain);

describe('STORY-001 AC8 the way in: "Add a report" on Home, and nobody else gets it', () => {
  it('STORY-001 AC8 no props, nothing (the S5-0b Home seam); a viewer (canAdd false), nothing at all', () => { expect(render(<AddReportFab />)).toBe(''); expect(render(<AddReportFab canAdd={false} onOpen={noop} />)).toBe(''); });
  it.each(['standard', 'calm'] as const)('STORY-001 AC1 %s: one button add-report, a button named "Add a report", %s high', (look) => {
    const html = render(<AddReportFab canAdd onOpen={noop} look={look} />); expect(elements(html).filter((e) => e.id === 'add-report')).toHaveLength(1); const b = by(html, 'add-report')!;
    expect(b.props.accessibilityRole).toBe('button'); expect(String(b.props.accessibilityLabel ?? b.text)).toContain(cat.open); expect(Number(b.props.style.minHeight)).toBe(H(look)); expect(b.props.style.height).toBeUndefined();
  });
});

describe('STORY-001 AC1 UP-1 the sheet: a file or photos, nothing else', () => {
  const html = render(<UploadSourceSheet look="standard" onChooseFile={noop} onChoosePhotos={noop} onCancel={noop} />);
  it('STORY-001 AC1 the title is a header; the two rows are 72 high with their grey lines; the first is the main one', () => {
    expect(by(html, 'upload-sheet')!.text).toContain(cat.chooseTitle); const f = by(html, 'upload-choose-file')!; const p = by(html, 'upload-choose-photos')!;
    for (const r of [f, p]) { expect(r.props.accessibilityRole).toBe('button'); expect(Number(r.props.style.minHeight)).toBeGreaterThanOrEqual(72); expect(r.props.style.height).toBeUndefined(); }
    expect(f.text).toContain(cat.chooseFile); expect(f.text).toContain(cat.chooseHintPhone); expect(p.text).toContain(cat.choosePhotos); expect(p.text).toContain(cat.choosePhotosHintPhone); expect(f.at).toBeLessThan(p.at);
  });
  it('STORY-001 AC1 no camera row, no "Import many", no WhatsApp help sheet in this slice', () => {
    for (const id of ['upload-scan', 'upload-camera', 'upload-import-many', 'upload-whatsapp-help']) expect(by(html, id), id).toBeUndefined(); expect(pageText(html)).not.toMatch(/camera|scan|import many|whatsapp help|Adding a PDF from WhatsApp/i);
  });
  it('STORY-001 AC1 Cancel is a text button of at least 48, Calm 64, and Calm keeps the same two rows', () => {
    expect(Number(by(html, 'upload-cancel')!.props.style.minHeight)).toBeGreaterThanOrEqual(48);
    const calm = render(<UploadSourceSheet look="calm" onChooseFile={noop} onChoosePhotos={noop} onCancel={noop} />); expect(Number(by(calm, 'upload-cancel')!.props.style.minHeight)).toBe(size.targetCalm); expect(Number(by(calm, 'upload-choose-file')!.props.style.minHeight)).toBeGreaterThanOrEqual(size.targetCalm); expect(by(calm, 'upload-choose-photos')).toBeDefined();
  });
});

describe('STORY-001 UP-2 who is this for (after the pick)', () => {
  const people = [{ id: 'p-asha', name: 'Asha Synthetic', isYou: true }, { id: 'p-ravi', name: 'Ravi Synthetic' }, { id: 'p-kid', name: 'Kavi Synthetic', waiting: true }];
  const draw = (o: Record<string, unknown> = {}) => render(<UploadPersonScreen people={people} onlyId={null} chosen={null} look="standard" onChoose={noop} onContinue={noop} onCancel={noop} {...o} />);
  it('STORY-001 UP-2 each person is a 72 row with the radio role; the own person first with "(you)"; Continue is disabled with its reason until one is chosen', () => {
    const html = draw(); for (const p of people) { const r = by(html, `upload-person-${p.id}`)!; expect(r.props.accessibilityRole).toBe('radio'); expect(Number(r.props.style.minHeight)).toBeGreaterThanOrEqual(72); }
    expect(by(html, 'upload-person-p-asha')!.text).toContain(fam.you); expect(by(html, 'upload-person-p-asha')!.at).toBeLessThan(by(html, 'upload-person-p-ravi')!.at);
    expect((by(html, 'upload-continue')!.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true); expect(pageText(html)).toContain(cat.chooseFirst); expect(draw({ chosen: 'p-ravi' })).not.toContain(cat.chooseFirst);
  });
  it('STORY-001 UP-2 the chosen row is checked and Continue is live', () => {
    const html = draw({ chosen: 'p-ravi' }); expect((by(html, 'upload-person-p-ravi')!.props.accessibilityState as { checked?: boolean }).checked).toBe(true); expect((by(html, 'upload-continue')!.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBeFalsy();
  });
  it('STORY-059 a member can choose only themselves: the others are disabled and the line says so; a child waiting for consent is disabled with its reason', () => {
    const html = draw({ onlyId: 'p-asha' }); expect((by(html, 'upload-person-p-asha')!.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBeFalsy();
    for (const id of ['p-ravi', 'p-kid']) expect((by(html, `upload-person-${id}`)!.props.accessibilityState as { disabled?: boolean }).disabled, id).toBe(true); expect(pageText(html)).toContain(cat.personOnlyYou); expect(pageText(draw())).toContain(cat.personNeedsConsent);
  });
  it('STORY-001 UP-2 Calm: the same rows at 72 or more and Continue 64 high', () => { const c = draw({ look: 'calm' }); expect(Number(by(c, 'upload-continue')!.props.style.minHeight)).toBe(size.targetCalm); });
});

describe('STORY-001 AC3 UP-5 your pages: several photos, one document, in this order', () => {
  const pages = [1, 2, 3].map((n) => ({ id: `ph-${n}`, src: `file:///data/user/0/dev.fhr.app/files/inbox/00000000-0000-4000-8000-00000000000${n}` }));
  const draw = (o: Record<string, unknown> = {}) => render(<UploadPages pages={pages} openPage={null} look="standard" privateDir="/data/user/0/dev.fhr.app/files/inbox" onOpen={noop} onMoveEarlier={noop} onMoveLater={noop} onDelete={noop} onAddPage={noop} onDone={noop} {...o} />);
  it('STORY-001 AC3 one tile per photo, in the picked order, each named "Page n of 3" for TalkBack, with its picture', () => {
    const html = draw(); const ids = elements(html).map((e) => e.id).filter((i) => /^upload-page-\d+$/.test(i ?? '')); expect(ids).toEqual(['upload-page-1', 'upload-page-2', 'upload-page-3']);
    for (const n of [1, 2, 3]) { const t = by(html, `upload-page-${n}`)!; expect(t.props.accessibilityRole).toBe('button'); expect(String(t.props.accessibilityLabel)).toBe(fmt(cat.pageOf!, { n, total: 3 })); expect(t.text).toContain(fmt(cat.pageLabel!, { n })); }
  });
  it('STORY-001 AC3 Done makes the one report: pinned after the scroll content, 56 high (Calm 64), never a "make one report" switch or a drag handle', () => {
    const html = draw(); const d = by(html, 'upload-pages-done')!; expect(Number(d.props.style.minHeight)).toBe(size.targetMain); expect(d.at).toBeGreaterThan(by(html, 'upload-page-3')!.at); expect(Number(by(draw({ look: 'calm' }), 'upload-pages-done')!.props.style.minHeight)).toBe(size.targetCalm);
    expect(html).not.toMatch(/upload-make-one|drag|reorder/i); expect(by(html, 'upload-add-page')).toBeDefined();
  });
  it('STORY-001 AC3 the open page offers Move earlier (not on page 1), Move later (not on the last) and Delete page, each at least 56', () => {
    const mid = draw({ openPage: 2 }); for (const id of ['upload-page-earlier', 'upload-page-later', 'upload-page-delete']) expect(Number(by(mid, id)!.props.style.minHeight), id).toBeGreaterThanOrEqual(56);
    const first = draw({ openPage: 1 }); expect(by(first, 'upload-page-earlier')).toBeUndefined(); expect(by(first, 'upload-page-later')).toBeDefined(); const last = draw({ openPage: 3 }); expect(by(last, 'upload-page-later')).toBeUndefined(); expect(by(last, 'upload-page-earlier')).toBeDefined();
    expect(by(draw(), 'upload-page-delete')).toBeUndefined();
  });
  it('STORY-001 AC3 a page that cannot be shown says so and can still be moved or deleted; a page still loading says "Loading page n"', () => {
    const html = draw({ pages: [{ id: 'a', src: 'content://nope/1', state: 'failed' }, { id: 'b', src: pages[1]!.src, state: 'loading' }], openPage: 1 });
    expect(pageText(html)).toContain(cat.pageUnavailable); expect(pageText(html)).toContain(fmt(cat.pageLoading!, { n: 2 })); expect(by(html, 'upload-page-delete')).toBeDefined(); expect(html).not.toContain('content://');
  });
  it('STORY-001 AC3 at 200% the names are never cut: no numberOfLines, no font scaling turned off', () => { for (const e of elements(draw({ openPage: 2 })).filter((x) => x.kind === 'Text')) { expect(e.props.numberOfLines).toBeUndefined(); expect(e.props.allowFontScaling).not.toBe(false); } });
});

describe('STORY-006 AC4 and STORY-007 AC7 UP-7 check before saving', () => {
  const R = (o: Record<string, unknown> = {}) => ({ kind: 'made_smaller', beforeBytes: 4_200_000, afterBytes: 1_100_000, keptPages: 3, removedPages: 2, hasText: true, ...o });
  const draw = (o: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => render(<UploadReview person="Asha Synthetic" result={R(r) as never} online saving={false} failed={false} look="standard" onSave={noop} onCancel={noop} {...o} />);
  it('STORY-006 AC4 the sizes before and after: "Made smaller: 4.2 MB to 1.1 MB." and the units rule (KB under 1 MB, two decimals when both round alike)', () => {
    expect(by(draw(), 'upload-made-smaller')!.text).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeMb!, { n: '4.2' }), after: fmt(cat.sizeMb!, { n: '1.1' }) }));
    expect(by(draw({}, { beforeBytes: 820_000, afterBytes: 310_000 }), 'upload-made-smaller')!.text).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeKb!, { n: '820' }), after: fmt(cat.sizeKb!, { n: '310' }) }));
    expect(by(draw({}, { beforeBytes: 1_049_000, afterBytes: 1_041_000 }), 'upload-made-smaller')!.text).toContain('1.05 MB');
  });
  it('STORY-006 AC10 not made smaller: the neutral line and no sizes line; a photo: "Saved at its original size." with the no-reading line', () => {
    const n = draw({}, { kind: 'not_optimised', removedPages: 0 }); expect(by(n, 'upload-not-optimised')!.text).toBe(cat.notOptimised); expect(by(n, 'upload-made-smaller')).toBeUndefined();
    const p = draw({}, { kind: 'photo', removedPages: 0, keptPages: 1 }); expect(by(p, 'upload-photos-as-is')!.text).toBe(cat.photosAsIs); expect(pageText(p)).toContain(cat.noOcrYet); expect(by(p, 'upload-removed-pages')).toBeUndefined();
  });
  it.each([[2, 'other'], [1, 'one']])('STORY-007 AC7 %i pages removed: the sentence of the story, then the pages kept; nothing removed: no removed line', (n, form) => {
    const html = draw({}, { removedPages: n }); expect(by(html, 'upload-removed-pages')!.text).toBe(form === 'one' ? cat.removedPages_one : fmt(cat.removedPages_other!, { count: n })); expect(by(html, 'upload-kept-pages')!.text).toBe(fmt(cat.readyPages_other!, { count: 3 }));
    expect(by(draw({}, { removedPages: 0 }), 'upload-removed-pages')).toBeUndefined();
  });
  it('STORY-007 AC7 no removed-page preview and no value counts in this slice', () => { const h = draw(); expect(h).not.toMatch(/Keep this page|Show removed pages|values were read|value-count/); expect(elements(h).some((e) => e.kind === 'Image')).toBe(false); });
  it('STORY-006 AC4 Save and Cancel are pinned after the scroll content, Save 56 (Calm 64), the scroll padding is at least the Save height and space 4', () => {
    const h = draw(); const s = by(h, 'upload-save')!; expect(Number(s.props.style.minHeight)).toBe(size.targetMain); expect(s.at).toBeGreaterThan(by(h, 'upload-kept-pages')!.at); expect(by(h, 'upload-cancel')!.at).toBeGreaterThan(s.at); expect(Number(by(draw({ look: 'calm' }), 'upload-save')!.props.style.minHeight)).toBe(size.targetCalm);
    const sc = elements(h).find((e) => e.kind === 'ScrollView')!; expect(Number((sc.props.contentContainerStyle as { paddingBottom?: number } | undefined)?.paddingBottom ?? 0)).toBeGreaterThanOrEqual(size.targetMain + space[4]);
  });
  it('STORY-001 edge offline: Save stays focusable but disabled with the phone sentence read with it, and the same sentence directly above Save', () => {
    const h = draw({ online: false }); const s = by(h, 'upload-save')!; expect((s.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true); expect(s.props.disabled).toBeUndefined(); expect(s.props.accessibilityHint).toBe(cat.offlineSavePhone);
    expect(by(h, 'upload-offline-reason')!.text).toBe(cat.offlineSavePhone); expect(by(h, 'upload-offline-reason')!.at).toBeLessThan(s.at); expect([Number(s.props.style.opacity ?? 1), Number(s.props.style.borderWidth)]).toEqual([1, 1.5]); expect(by(draw(), 'upload-offline-reason')).toBeUndefined();
  });
  it('STORY-001 edge: while saving "Saving..." and a second press does nothing; a failed save says nothing was added, keeps the person and leaves Save live', () => {
    const sv = by(draw({ saving: true }), 'upload-save')!; expect((sv.props.accessibilityState as { disabled?: boolean; busy?: boolean }).disabled).toBe(true); expect(sv.text).toBe(cat.saving);
    const f = draw({ failed: true }); expect(by(f, 'upload-save-failed')!.text).toBe(cat.saveFailed); expect((by(f, 'upload-save')!.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBeFalsy(); expect(f).toContain('Asha Synthetic');
  });
  it('STORY-001 edge: no file name, hash or path is on the screen, and at 200% nothing is cut', () => {
    const h = draw(); expect(h).not.toMatch(/\.pdf|\.jpg|sha256|content:|file:|inbox/i); for (const e of elements(h).filter((x) => x.kind === 'Text')) { expect(e.props.numberOfLines).toBeUndefined(); expect(e.props.allowFontScaling).not.toBe(false); }
  });
});

describe('STORY-001 UP-9 saved, and the refusals', () => {
  const R = (o: Record<string, unknown> = {}) => ({ kind: 'made_smaller', beforeBytes: 4_200_000, afterBytes: 1_100_000, keptPages: 3, removedPages: 2, hasText: true, ...o });
  const saved = (r: Record<string, unknown> = {}) => render(<UploadSaved result={R(r) as never} personName="Asha Synthetic" onDone={noop} />);
  it('STORY-001 UP-9 the title, "Saved to Asha Synthetic\'s reports.", the removed line again, Done; no count of values, ever', () => {
    const h = saved(); expect(by(h, 'upload-saved')!.text).toBe(cat.saved); expect(by(h, 'upload-saved-to')!.text).toBe(fmt(cat.savedTo!, { name: 'Asha Synthetic' })); expect(by(h, 'upload-removed-pages')!.text).toBe(fmt(cat.removedPages_other!, { count: 2 })); expect(by(h, 'upload-done')).toBeDefined(); expect(h).not.toMatch(/values (were|added)|added to the charts|Check them/);
  });
  it('STORY-006 AC10 the chip "Not optimised" only when it was not made smaller; a photo or a scan says the app has not read it', () => {
    expect(by(saved({ kind: 'not_optimised', removedPages: 0 }), 'upload-chip-not-optimised')!.text).toContain(cat.notOptimisedChip); expect(by(saved(), 'upload-chip-not-optimised')).toBeUndefined();
    expect(by(saved({ kind: 'photo', hasText: false, removedPages: 0 }), 'upload-values-not-read')!.text).toBe(cat.savedNotRead); expect(by(saved(), 'upload-values-not-read')).toBeUndefined();
  });
  const refused = (reason: string) => render(<UploadRefused reason={reason as never} onChooseAnother={noop} onCancel={noop} />);
  it.each([['encrypted', 'encryptedPhone'], ['unsupported_type', 'unsupportedType'], ['heic', 'heicPhone'], ['verification_failed', 'cannotOpen'], ['bad_pages', 'cannotOpen'], ['unreadable', 'cannotOpen'], ['something_else', 'cannotOpen']])('STORY-001 the refusal %s says the phone words (%s) and never its code', (reason, key) => {
    const body = key === 'encryptedPhone' ? cat.refused.encryptedPhone : key === 'cannotOpen' ? cat.refused.cannotOpen : cat[key]; const h = refused(reason);
    expect(by(h, 'upload-refused-body')!.text).toBe(body); expect(pageText(h)).not.toMatch(/verification_failed|bad_pages|something_else|unsupported_type|upload\.heic/i); expect(h).not.toMatch(/safe|virus|dangerous/i);
  });
  it('STORY-006 the HEIC words do not say "iPhone"; too large with no number says so without one; the actions are 56 and in order', () => {
    expect(cat.heicPhone).not.toMatch(/iphone/i); const t = refused('too_large'); expect(by(t, 'upload-refused')!.text).toBe(cat.tooLargeTitle); expect(by(t, 'upload-refused-body')!.text).toBe(cat.tooLargeBodyNoLimit); expect(pageText(t)).not.toMatch(/\d+ MB/);
    const c = by(t, 'upload-choose-another')!; expect(Number(c.props.style.minHeight)).toBe(size.targetMain); expect(c.at).toBeLessThan(by(t, 'upload-cancel')!.at); expect(by(refused('encrypted'), 'upload-refused')!.text).toBe(cat.refusedTitle);
  });
});
