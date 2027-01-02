// The messages between the page and the two engine workers. Only bytes, page numbers and reason codes travel: never a file name, and no text of a file leaves a worker except through `inspect`.
export interface Inspected { pageCount: number; pageTexts: string[]; hasJSActions: boolean; attachments: number }
/** One page as the classifier needs it: its text items in points (origin top left) and the share of the page covered by drawn shapes of some size. */
export interface PageLayout { page: number; width: number; height: number; items: { text: string; x: number; y: number; w: number; h: number }[]; graphicsAreaFraction: number }
/** S5-A12: per page where images are painted and whether text is hidden (null: cannot be told), and the Producer and Creator of the file as picked. */
export interface PageImages { pages: ({ images: { x: number; y: number; w: number; h: number }[]; invisibleText: boolean } | null)[]; metadata: { producer: string | null; creator: string | null } }
export type InspectorRequest = { type: 'inspect'; id: number; bytes: ArrayBuffer } | { type: 'analyse'; id: number; bytes: ArrayBuffer };
export type InspectorReply = { type: 'inspected'; id: number; ok: true; result: Inspected } | { type: 'inspected'; id: number; ok: false } | { type: 'analysed'; id: number; ok: true; pages: PageLayout[] } | { type: 'analysed'; id: number; ok: false };
export type EditorRequest = { type: 'strip'; id: number; bytes: ArrayBuffer } | { type: 'shrink'; id: number; bytes: ArrayBuffer } | { type: 'optimise'; id: number; bytes: ArrayBuffer; plan: { remove: number[]; kinds: string[] } } | { type: 'inspected'; id: number; ok: boolean; result?: Inspected } | { type: 'images'; id: number; bytes: ArrayBuffer; picked: Uint8Array } | { type: 'blank'; id: number; bytes: ArrayBuffer };
export type EditorReply =
  | { type: 'inspect'; id: number; bytes: ArrayBuffer }
  | { type: 'stripped'; id: number; ok: true; bytes: ArrayBuffer; pageCount: number }
  | { type: 'stripped'; id: number; ok: false; reason: string }
  | { type: 'optimised'; id: number; ok: true; bytes: ArrayBuffer; pageCount: number; removedPageCount: number; label: 'not_optimised' | null }
  | { type: 'optimised'; id: number; ok: false; reason: string }
  | { type: 'shrunk'; id: number; ok: true; bytes: ArrayBuffer; pageCount: number; notOptimised?: true }
  | { type: 'shrunk'; id: number; ok: false; reason: string; notOptimised?: true }
  | { type: 'imaged'; id: number; result: PageImages }
  | { type: 'blanked'; id: number; blank: boolean[] | null };
