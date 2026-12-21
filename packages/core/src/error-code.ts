// STORY-096 AC4: the one thing an error boundary may log about an error is a CODE. The message, the name, the stack, the cause and every other property of an error can hold record data,
// so none of them is read. A code is read only from an OWN string `code` of the shape [a-z0-9_]{1,64} (a database, network or handler code of ours); anything else is `render_error`.
// Nothing here calls toString, toJSON or valueOf of the error, and nothing throws: a getter or proxy that throws costs the code only.

const SHAPE = /^[a-z0-9_]{1,64}$/;
export const RENDER_ERROR = 'render_error';

export function appErrorCode(e: unknown): string {
  try {
    if (typeof e !== 'object' || e === null) return RENDER_ERROR;
    const d = Object.getOwnPropertyDescriptor(e, 'code');
    // a data property only: an accessor would run code of the error
    if (!d || !('value' in d)) return RENDER_ERROR;
    const v: unknown = d.value;
    return typeof v === 'string' && SHAPE.test(v) ? v : RENDER_ERROR;
  } catch {
    return RENDER_ERROR;
  }
}

/** Exactly what the boundary hands to `log()`. */
export function renderErrorLog(e: unknown): { event: 'render_failed'; fields: { errorCode: string } } {
  return { event: 'render_failed', fields: { errorCode: appErrorCode(e) } };
}
