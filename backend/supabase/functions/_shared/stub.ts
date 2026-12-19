// Slice 1 stub for the nightly purge functions: authenticated by x-job-secret, does nothing, answers {"processed":0}.
// Real behaviour arrives in slice 4 (STORY-082 AC1-8).
import { hasSecret, json, methodNotAllowed, unauthorized } from './respond.ts';

export function jobStub(): (req: Request) => Promise<Response> {
  return async (req) => {
    if (!(await hasSecret(req, 'x-job-secret', 'JOB_SECRET'))) return unauthorized();
    if (req.method !== 'POST') return methodNotAllowed();
    return json(200, { processed: 0 });
  };
}
