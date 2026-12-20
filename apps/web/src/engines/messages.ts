// The messages between the page and the two engine workers. Only bytes, page numbers and reason codes travel: never a file name, and no text of a file leaves a worker except through `inspect`.
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
export type InspectorRequest = { type: 'inspect'; id: number; bytes: ArrayBuffer };
export type InspectorReply = { type: 'inspected'; id: number; ok: true; result: Inspected } | { type: 'inspected'; id: number; ok: false };
export type EditorRequest = { type: 'strip'; id: number; bytes: ArrayBuffer } | { type: 'inspected'; id: number; ok: boolean; result?: Inspected };
export type EditorReply =
  | { type: 'inspect'; id: number; bytes: ArrayBuffer }
  | { type: 'stripped'; id: number; ok: true; bytes: ArrayBuffer; pageCount: number }
  | { type: 'stripped'; id: number; ok: false; reason: string };
