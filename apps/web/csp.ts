// The Content-Security-Policy of the web app, one template (STORY-091, STORY-087 security design). Only `connect-src` varies: our own origin, the Supabase project,
// and the document storage origins the data export downloads from (signed links point there). Used by vite.config.ts for the meta tag and the generated `_headers`.

/** Exact `https://host` origins: no path, no port, no wildcard, at most two (the R2 and B2 endpoints). Outside production builds a plain `http://host[:port]` is allowed too (the MinIO stand-in). */
export function parseStorageOrigins(raw: string | undefined, o: { production: boolean }): string[] {
  const items = (raw ?? '').split(/[\s,]+/).filter(Boolean);
  if (items.length === 0) {
    if (o.production) throw new Error('VITE_STORAGE_ORIGINS must list the R2 and B2 storage origins for a production build (exact https origins, at most two)');
    return [];
  }
  if (items.length > 2) throw new Error('VITE_STORAGE_ORIGINS lists at most two origins');
  const https = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  const http = /^http:\/\/[a-z0-9.-]+(:\d{1,5})?$/;
  for (const x of items) {
    if (!(https.test(x) || (!o.production && http.test(x)))) throw new Error('VITE_STORAGE_ORIGINS must hold exact https origins: no path, no port, no wildcard');
  }
  return [...new Set(items)];
}

export const supabaseOrigin = (url: string | undefined): string | null => {
  try { return url ? new URL(url).origin : null; } catch { return null; }
};

export const cspFor = (supabase: string | null, storage: string[] = []): string => [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${supabase ? ` ${supabase}` : ''}${storage.map((s) => ` ${s}`).join('')}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
