// STORY-067 AC13 and STORY-066 AC6 (the log half), SR-30/F4: neither the invite token, the Google ID token, the access token nor
// the email appears in the Edge Function logs. The CI job starts `supabase functions serve` with its output teed to the file
// named by FUNCTIONS_LOG_FILE (SLICE2_ACCEPTANCE.md section 5); this test exercises every slice 2 function, success and failure,
// and then searches that file. It throws, never skips, if the variable is missing.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, counts, freshFamily, idToken, newInvite, openDb, prepare, preview, randomToken, redeem, requireEnv, signIn } from './helpers/flow.ts';

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => { requireEnv(); db = await openDb(); });
afterAll(async () => { await db?.close(); });
beforeEach(async () => { await freshFamily(db); });

describe('STORY-067 no secrets in function logs', () => {
  it('STORY-067 AC13 invite token, ID token, access token and email never appear in the function logs', async () => {
    const logFile = process.env.FUNCTIONS_LOG_FILE;
    if (!logFile) throw new Error('FUNCTIONS_LOG_FILE must name the file the functions server output is written to');
    const logSize = () => readFileSync(logFile, 'utf8').length;
    const startAt = logSize();

    const good = await newInvite(db);
    const expired = await newInvite(db, { expiresAt: `now() - interval '1 second'` });
    const unknown = randomToken();
    const nonce = randomToken();
    const id = await idToken('sister', nonce);
    const badId = await idToken('brother', nonce, { badSignature: true });
    for (const t of [good, expired, unknown]) await preview(t);
    await prepare(good, id, nonce);
    await prepare(good, badId, nonce);
    await prepare(expired, id, nonce);
    const session = (await (await signIn(id, nonce)).json()) as { access_token: string };
    await redeem(session.access_token, good);
    await redeem(session.access_token, good); // second time: error path
    await redeem('garbage-bearer-token', good);
    await counts(db, IDENTITIES.sister!.email);

    await new Promise((r) => setTimeout(r, 1500)); // let the log writer flush
    const log = readFileSync(logFile, 'utf8').slice(startAt);
    expect(log.length, 'the functions produced no log output at all: is FUNCTIONS_LOG_FILE the right file?').toBeGreaterThan(0);
    const secrets: Record<string, string> = {
      'invite token (good)': good, 'invite token (expired)': expired, 'invite token (unknown)': unknown,
      'Google ID token': id, 'bad ID token': badId, 'access token': session.access_token, nonce,
      'email': IDENTITIES.sister!.email, 'ID token payload': id.split('.')[1]!,
    };
    for (const [name, value] of Object.entries(secrets)) expect(log.includes(value), `${name} found in function logs`).toBe(false);
    // a SHA-256 hash of a token is as good as the token for matching, so it must not be logged either
    const { createHash } = await import('node:crypto');
    for (const t of [good, expired]) expect(log.toLowerCase().includes(createHash('sha256').update(t).digest('hex')), 'token hash found in logs').toBe(false);
  });
});
