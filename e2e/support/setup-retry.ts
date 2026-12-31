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

/** What an answer held, in words that are safe to print: that it was empty, a fixed code, or a size. Never the body itself. */
export async function describeAnswer(res: Response): Promise<string> {
  const text = await res.clone().text().catch(() => null);
  if (text === null) return 'a body that could not be read';
  if (text === '') return 'an empty body';
  if (await neverReachedFunction(res)) return "the runtime's own 500";
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* not JSON: only the size is said */ }
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof b.error === 'string' && /^[a-z][a-z_]{0,39}$/.test(b.error)) return `the code ${b.error}`; // ours: {"error": <code>}
  if (typeof b.code === 'string' && /^[A-Z][A-Z_]{0,39}$/.test(b.code)) return `the runtime code ${b.code}`;
  return `a body of ${text.length} characters without a fixed code`;
}

/** An answer that is not 2xx fails the set-up, and the caller names only its status: what it held is said here. */
async function reported(name: string, res: Response): Promise<Response> {
  if (!res.ok) process.stderr.write(`\nset-up request ${name} answered ${res.status} with ${await describeAnswer(res)}\n`);
  return res;
}

/** Sends once, and once more only when the first answer proves our function never saw the request. Each repeat is one `fhr-flake` annotation (the flake ledger counts it). */
export async function sendSetup(name: string, send: () => Promise<Response>): Promise<Response> {
  const first = await send();
  if (!(await neverReachedFunction(first))) return reported(name, first);
  // stderr, not stdout: run-maestro.sh reads the stdout of some seeds. The Actions runner reads workflow commands from both.
  process.stderr.write(`\n::warning title=fhr-flake::label=worker-retired-setup class=edge-runtime ${name} did not reach the function (runtime 500); repeating the set-up request once\n`);
  return reported(name, await send());
}
