// STORY-087 AC11: "Last export" counts a family export whose file was saved, not one that was only started; and saying so to the server is best effort.
import { describe, expect, it } from 'vitest';
import { createExportSource, createFamilyApi, isSavedCopy } from '../src/index.ts';

const options = (answer: (url: string) => Response, asked: string[]) => ({ url: 'https://x.test', publishableKey: 'k', fetchFn: (async (u: string) => { asked.push(String(u)); return answer(String(u)); }) as unknown as typeof fetch });

describe('STORY-087 AC11 the last export', () => {
  it('STORY-087 AC11 reads the newest saved export, not a later one that was only started', async () => {
    const log = [{ action: 'export', at: '2026-12-30T10:00:00Z' }, { action: 'export_saved', at: '2026-09-12T10:00:00Z' }];
    const wanted = (u: string) => new URL(u).searchParams.get('action')?.replace(/^eq\./, '');
    const source = createExportSource(options((u) => Response.json(log.filter((r) => r.action === wanted(u)).map(({ at }) => ({ at }))), []), async () => 't');
    expect(await source.lastFamilyExport()).toBe('2026-09-12T10:00:00Z');
  });
  it('STORY-087 AC11 an export that was only started leaves no date', async () => {
    const source = createExportSource(options((u) => Response.json(new URL(u).searchParams.get('action') === 'eq.export' ? [{ at: '2026-12-30T10:00:00Z' }] : []), []), async () => 't');
    expect(await source.lastFamilyExport()).toBeNull();
  });
  it.each<[string, () => Response, string | null]>([
    ['the server fails', () => new Response(null, { status: 500 }), 't'],
    ['the phone is offline', () => { throw new TypeError('Failed to fetch'); }, 't'],
    ['the session has ended', () => Response.json([]), null],
    ['the answer is not a list', () => Response.json({}), 't'],
    ['the row has no time', () => Response.json([{ at: null }]), 't'],
  ])('STORY-087 AC11 when %s it is not known, which is not the same as none', async (_when, answer, token) => {
    expect(await createExportSource(options(answer, []), async () => token).lastFamilyExport()).toBeUndefined();
  });
  it.each([[3, 0, true], [2, 1, true], [0, 0, true], [0, 3, false]])('STORY-087 AC11 %i reports in the file and %i missing: a copy? %s', (files, missing, copy) => {
    expect(isSavedCopy({ files, missing: Array.from({ length: missing }, () => ({ document_id: 'd' })) })).toBe(copy);
  });
  it.each([[204, true], [403, false], [500, false]])('STORY-087 AC11 record_export_saved answers %s: %s, and never throws', async (status, ok) => {
    const asked: string[] = [];
    expect(await createFamilyApi(options(() => new Response(null, { status }), asked)).recordExportSaved('t')).toBe(ok);
    expect(asked).toEqual(['https://x.test/rest/v1/rpc/record_export_saved']);
  });
});
