// STORY-087: what an export screen shows, the same on web and mobile. The screens only draw it; runExport and the app's ports decide it.
import type { ExportErrorCode } from './index.ts';

export type ExportView =
  | { k: 'idle' }
  | { k: 'running'; done: number; total: number }
  | { k: 'done'; files: number; missing: number }
  | { k: 'failed'; code: ExportErrorCode };
