// STORY-087, STORY-096: the export's log lines. `runExport` names its events and error codes at run time through its `log` port; the logger's registry rule wants string literals,
// so this maps each known event and code to a literal call. Anything else is dropped. Only counts and a duration are ever passed on, never an id, a name or a value.
import { log } from '../logger.ts';

interface Fields { count?: unknown; durationMs?: unknown; errorCode?: unknown }

export function exportLog(event: string, fields: Fields = {}): void {
  const count = typeof fields.count === 'number' ? fields.count : undefined;
  const durationMs = typeof fields.durationMs === 'number' ? fields.durationMs : undefined;
  switch (event) {
    case 'export.started': log('export.started', { count }); return;
    case 'export.finished': log('export.finished', { count, durationMs }); return;
    case 'export.file_missing': log('export.file_missing'); return;
    case 'export.failed':
      switch (fields.errorCode) {
        case 'offline': log('export.failed', { errorCode: 'offline' }); return;
        case 'owner_only': log('export.failed', { errorCode: 'owner_only' }); return;
        case 'log_failed': log('export.failed', { errorCode: 'log_failed' }); return;
        case 'archive_too_large': log('export.failed', { errorCode: 'archive_too_large' }); return;
        case 'unavailable': log('export.failed', { errorCode: 'unavailable' }); return;
        default: log('export.failed', { errorCode: 'failed' }); return;
      }
    default: return;
  }
}
