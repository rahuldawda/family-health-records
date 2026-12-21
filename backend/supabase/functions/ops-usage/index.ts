// STORY-099 AC6: database size and document bytes per provider for the daily usage job. Authenticated by x-job-secret.
// Answers exactly {"db_bytes", "r2_bytes", "b2_docs_bytes"}, three integers (S4-7). Totals only: no id, no count of people. The db-backups bucket is measured by the job itself.
import { hasSecret, json, methodNotAllowed, serverError, unauthorized } from '../_shared/respond.ts';
import { rpc } from '../_shared/rest.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

Deno.serve(withErrorBoundary(async (req) => {
  if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
  if (req.method !== 'POST') return methodNotAllowed();

  try {
    const [db, r2, b2] = await Promise.all([rpc('db_size_bytes'), rpc('storage_bytes_in_use', { p_provider: 'r2' }), rpc('storage_bytes_in_use', { p_provider: 'b2' })]);
    const bytes = Number(db.data);
    const r2Bytes = Number(r2.data);
    const b2Bytes = Number(b2.data);
    if (db.error || r2.error || b2.error || !Number.isSafeInteger(bytes) || bytes <= 0 || !Number.isSafeInteger(r2Bytes) || r2Bytes < 0 || !Number.isSafeInteger(b2Bytes) || b2Bytes < 0) return serverError();
    return json(200, { db_bytes: bytes, r2_bytes: r2Bytes, b2_docs_bytes: b2Bytes });
  } catch {
    return serverError();
  }
}));
