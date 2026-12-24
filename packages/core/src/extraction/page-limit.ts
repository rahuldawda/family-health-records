// Its own module so that the readers of a report (metadata, doc-type) do not import the upload job: values.ts imports metadata, and upload-job imports values (no cycle).
/** The most one page's text may hold: the database refuses more, and nothing is cut silently (security R5.2). */
export const MAX_PAGE_TEXT = 200_000;
