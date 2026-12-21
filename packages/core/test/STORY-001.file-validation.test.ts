// STORY-001 AC4 (S5-A6): which files may be added, by type, and the plain-language message each refusal uses. Module under test: packages/core/src/extraction/upload-job.ts, exported from @fhr/core
//   ACCEPTED_TYPES: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] (the list create-upload and the documents table accept; HEIC cannot be stored, see docs/testing/s5/S5-A6.md, decision 3)
//   validateFile({ type: string, head?: Uint8Array }) -> { ok: true, kind: 'pdf' | 'jpeg' | 'png' | 'webp' } | { ok: false, messageKey: 'upload.unsupportedType' | 'upload.heic' }
//     the declared type must be on the list; when the first bytes (`head`, at least 12) are given they must also match it (%PDF-, FF D8 FF, the PNG signature, RIFF....WEBP): a renamed file is refused with the
//     same plain message; HEIC and HEIF (image/heic, image/heif) get their own message key, because the person can fix it by saving as JPEG; nothing about the file is in the answer.
//   isFolder(entry: { kind: 'file' | 'directory' } | { type: string, size: number }): a dropped folder is refused with 'upload.folder' (design: "Folders can't be added. Choose the files inside.") by the screen; the core helper is
//     validateDrop(entries) -> { files, folders: number }
// The keys exist in packages/i18n/locales/en/upload.json (STORY-001-keys test of the i18n package). Synthetic bytes only.
import { describe, expect, it } from 'vitest';
import { ACCEPTED_TYPES, validateDrop, validateFile } from '../src/extraction/upload-job.ts';

const head = (...b: number[]) => Uint8Array.from([...b, ...Array(Math.max(0, 16 - b.length)).fill(0)]);
const PDF = head(0x25, 0x50, 0x44, 0x46, 0x2d);
const JPG = head(0xff, 0xd8, 0xff, 0xe0);
const PNG = head(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = head(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);
const GIF = head(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
const ZIP = head(0x50, 0x4b, 0x03, 0x04);

describe('STORY-001 AC4 the accepted list', () => {
  it('STORY-001 AC4 the list is PDF, JPEG, PNG and WebP, in that order', () => { expect([...ACCEPTED_TYPES]).toEqual(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']); });
  it.each([['application/pdf', 'pdf', PDF], ['image/jpeg', 'jpeg', JPG], ['image/png', 'png', PNG], ['image/webp', 'webp', WEBP]] as const)('STORY-001 AC4 %s is accepted, by its type alone and with its first bytes', (type, kind, h) => {
    expect(validateFile({ type })).toEqual({ ok: true, kind }); expect(validateFile({ type, head: h })).toEqual({ ok: true, kind });
  });
  it.each(['application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'text/plain', 'text/html', 'image/gif', 'image/svg+xml', 'image/tiff', 'application/octet-stream', 'video/mp4', '', 'PDF', 'application/pdf; charset=x', ' application/pdf'])('STORY-001 AC4 the type %j is refused with the plain message key', (type) => {
    expect(validateFile({ type })).toEqual({ ok: false, messageKey: 'upload.unsupportedType' });
  });
  it.each(['image/heic', 'image/heif', 'image/heic-sequence'])('STORY-001 AC4 %s has its own message: the person can save it as a JPEG', (type) => {
    expect(validateFile({ type })).toEqual({ ok: false, messageKey: 'upload.heic' });
  });
});

describe('STORY-001 AC4 the first bytes must agree with the type', () => {
  it.each([
    ['application/pdf', ZIP], ['application/pdf', JPG], ['image/jpeg', PDF], ['image/jpeg', PNG], ['image/png', JPG], ['image/webp', PNG], ['image/png', GIF], ['image/webp', head(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45)],
  ] as const)('STORY-001 AC4 %s with other bytes is refused with the same plain message', (type, h) => { expect(validateFile({ type, head: h })).toEqual({ ok: false, messageKey: 'upload.unsupportedType' }); });
  it('STORY-001 AC4 a head that is too short to tell is refused, not guessed', () => {
    expect(validateFile({ type: 'application/pdf', head: Uint8Array.from([0x25, 0x50]) })).toEqual({ ok: false, messageKey: 'upload.unsupportedType' });
    expect(validateFile({ type: 'image/webp', head: Uint8Array.from([0x52, 0x49, 0x46, 0x46]) })).toEqual({ ok: false, messageKey: 'upload.unsupportedType' });
  });
  it('STORY-001 AC4 a refusal holds the message key and nothing about the file', () => {
    const r = validateFile({ type: 'application/zip', head: ZIP }); expect(Object.keys(r).sort()).toEqual(['messageKey', 'ok']);
  });
  it('STORY-001 AC4 nothing is printed, and a head that is not bytes does not throw', () => {
    expect(() => validateFile({ type: 'application/pdf', head: 'text' as never })).not.toThrow(); expect(validateFile({ type: 'application/pdf', head: 'text' as never }).ok).toBe(false);
    expect(validateFile(null as never)).toEqual({ ok: false, messageKey: 'upload.unsupportedType' });
  });
});

describe('STORY-001 UP-1 a dropped folder is not a file', () => {
  it('STORY-001 UP-1 folders are counted and left out, files are kept in order', () => {
    const a = { type: 'application/pdf', size: 1 }; const b = { type: 'image/jpeg', size: 2 };
    expect(validateDrop([a, { kind: 'directory' } as never, b, { kind: 'directory' } as never])).toEqual({ files: [a, b], folders: 2 });
    expect(validateDrop([])).toEqual({ files: [], folders: 0 });
  });
});
