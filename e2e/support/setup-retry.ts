// For test SET-UP only (seeding a family, uploading a fixture): never for the request a test asserts on, and never for the app's own requests.
//
// Under `edge_runtime.policy = "per_worker"` a request can arrive while its worker is being retired (docs/CI.md, "Edge runtime workers"). The CLI's main
// service retries that itself only for a request without a body, so a POST gets the runtime's own answer: HTTP 500 and RUNTIME_500 below. Measured on
// supabase/edge-runtime v1.82.0 (the version CLI 3.7.0 serves), 23 Dec 2026: every such answer matched one `WorkerAlreadyRetired` log line, and in the
// run that traced request ids (35 answers) the handler ran for none. The same run's 503 answers with an empty body came AFTER the handler had run, so a
// 503 is never repeated. Our own handlers answer `{"error": <code>}` (functions/_shared), so a 500 from our code is returned at once.

/** The whole body the runtime's main service writes for an error it has no code for. */
export const RUNTIME_500 = { code: 'Internal Server Error', message: 'Request failed due to an internal server error' } as const;

export async function neverReachedFunction(res: Response): Promise<boolean> {
  if (res.status !== 500) return false;
  const body: unknown = await res.clone().json().catch(() => null);
  if (typeof body !== 'object' || body === null) return false;
  const b = body as Record<string, unknown>;
  return Object.keys(b).length === 2 && b.code === RUNTIME_500.code && b.message === RUNTIME_500.message;
}

/** Sends once, and once more only when the first answer proves our function never saw the request. Each repeat is one `fhr-flake` annotation (the flake ledger counts it). */
export async function sendSetup(name: string, send: () => Promise<Response>): Promise<Response> {
  const first = await send();
  if (!(await neverReachedFunction(first))) return first;
  // stderr, not stdout: run-maestro.sh reads the stdout of some seeds. The Actions runner reads workflow commands from both.
  process.stderr.write(`\n::warning title=fhr-flake::label=worker-retired-setup class=edge-runtime ${name} did not reach the function (runtime 500); repeating the set-up request once\n`);
  return send();
}
