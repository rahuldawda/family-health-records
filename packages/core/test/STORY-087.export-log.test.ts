// STORY-087, STORY-096: the export's log lines are registered codes and counts only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportLog } from '../src/export/log.ts';

afterEach(() => vi.restoreAllMocks());
const lines = (f: () => void) => { const s = vi.spyOn(console, 'info').mockImplementation(() => undefined); f(); return s.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>); };

describe('STORY-087 exportLog', () => {
  it('STORY-087 known events become one line each, with counts only', () => {
    expect(lines(() => { exportLog('export.started', { count: 3 }); exportLog('export.finished', { count: 3, durationMs: 12 }); exportLog('export.file_missing'); }))
      .toEqual([{ event: 'export.started', count: 3 }, { event: 'export.finished', count: 3, durationMs: 12 }, { event: 'export.file_missing' }]);
  });
  it('STORY-087 a failure keeps its code, and an unknown code or event is not passed on', () => {
    expect(lines(() => { exportLog('export.failed', { errorCode: 'log_failed' }); exportLog('export.failed', { errorCode: 'Mina Member' }); exportLog('something.else', { count: 1 }); }))
      .toEqual([{ event: 'export.failed', errorCode: 'log_failed' }, { event: 'export.failed', errorCode: 'failed' }]);
  });
});
