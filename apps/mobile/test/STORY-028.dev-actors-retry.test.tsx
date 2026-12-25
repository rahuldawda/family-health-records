// STORY-028 (developer tests, Android): a "who can check" read that failed is made again the ways the other reads are: the person is back on Home, "Try again", or the connection returns. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyApi, PersonChoiceController, SummaryRead } from '@fhr/core';
import { renderSettled, resetRender } from './helpers/mini-render.ts';
import type { SummaryContextValue } from '../src/summary/SummaryProvider.tsx';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', waitingActors: () => ({ canConfirm: true, by: null }) }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready' }) }));
const { SummaryProvider, useSummary } = await import('../src/summary/SummaryProvider.tsx');

const read: SummaryRead = async () => ({ ok: true, rows: [], pending: 2, reports: 1 });
const loads = vi.fn<() => Promise<unknown>>();
const family = { loadFamilyRows: loads } as unknown as FamilyApi;
const choice = { resolve: () => ({ personId: 'p1' }) } as unknown as PersonChoiceController;
const getToken = async () => 'token';
let seen: SummaryContextValue | null = null;
const keep = (v: SummaryContextValue | null) => { seen = v; };
const Seen = () => { keep(useSummary()); return null; };
const draw = (online = true) => renderSettled(<SummaryProvider choice={choice} read={read} family={family} getToken={getToken} online={online}><Seen /></SummaryProvider>);

const failures: [string, () => Promise<unknown>][] = [['an answer that says it failed', async () => ({ ok: false })], ['a request that could not be made', async () => { throw new Error('x'); }]];
const ways: [string, () => Promise<unknown>][] = [
  ['back on Home', async () => { seen!.refresh(); await draw(); }],
  ['"Try again"', async () => { seen!.retry(); await draw(); }],
  ['the connection returns', async () => { await draw(false); await draw(true); }],
];

beforeEach(() => { resetRender(); loads.mockReset(); seen = null; });

describe.each(failures)('STORY-028 who can check could not be read: %s', (_name, fail) => {
  it.each(ways)('STORY-028 it is read again when %s, and "Check them" comes', async (_way, go) => {
    loads.mockImplementationOnce(fail).mockResolvedValue({ ok: true });
    await draw();
    expect(seen!.view.kind).toBe('waiting');
    expect(seen!.waiting.canConfirm).toBe(false);
    await go(); await draw();
    expect(loads).toHaveBeenCalledTimes(2);
    expect(seen!.waiting.canConfirm).toBe(true);
  });
});

describe('STORY-028 who can check was read', () => {
  it('STORY-028 it is not read again on the way back or when the connection returns, and the functions handed to Home stay the same', async () => {
    loads.mockResolvedValue({ ok: true });
    await draw();
    const { refresh, retry } = seen!;
    seen!.refresh(); await draw();
    await draw(false); await draw(true);
    expect(loads).toHaveBeenCalledTimes(1);
    expect(seen!.refresh).toBe(refresh);
    expect(seen!.retry).toBe(retry);
  });
});
