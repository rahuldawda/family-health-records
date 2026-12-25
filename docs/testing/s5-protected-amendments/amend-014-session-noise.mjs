#!/usr/bin/env node
// Amendment for STORY-014 (web e2e, "the answer is memory only"): the time in the app's own session record can hold the digits of the test value. Test noise; the forbidden words stay as they are.
// Seen in CI run 51733244036, job 159927205078 (Firefox): the value under test is 142 and sessionStorage held fhr.session={"accessToken":"","refreshToken":"...","expiresAt":1798181142}.
// The test already takes ids, times and tokens out before it looks for 142, but only in the spelling `expires_at`; the app writes `expiresAt` (apps/web/src/session-store.ts), so any second that
// ends in 142, or holds it, failed the test. The refresh token is random too. Only those two fields go, and only when they hold a 10-digit number and a token.
//
//   node docs/testing/s5-protected-amendments/amend-014-session-noise.mjs --check
//   node docs/testing/s5-protected-amendments/amend-014-session-noise.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const check = process.argv.includes('--check');
const root = resolve(import.meta.dirname, '../../..');
const FILE = 'e2e/web/STORY-014-value-review.spec.ts';
const OLD = String.raw`.replace(/expires_at\\*"?:\d{10}/g, '')).not.toMatch(/confirmed|rejected|verification_status|LDL|142|Synthetic/);`;
const NEW = String.raw`.replace(/expires_at\\*"?:\d{10}/g, '').replace(/"expiresAt":\d{10}(?=[,}])/g, '').replace(/"refreshToken":"[\w-]+"/g, '')).not.toMatch(/confirmed|rejected|verification_status|LDL|142|Synthetic/);`;

const text = readFileSync(resolve(root, FILE), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${FILE}: the old text occurs ${n} times, not once\nNothing was changed.\n`); process.exit(1); }
if (!check) writeFileSync(resolve(root, FILE), text.replace(OLD, () => NEW));
process.stdout.write(`${check ? 'ok' : 'amended'}: ${FILE}\n${check ? 'nothing was changed\n' : ''}`);
