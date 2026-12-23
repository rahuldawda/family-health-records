#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), fast path (a wait only; the qa-lead to note): e2e/mobile/STORY-067-accept-invite.yaml opens the used invite link straight after
// `launchApp: clearState: true`. Job 157650094694 (PR #105, B7): the wait for "This invite can't be used" failed after 25 s and the screen dump shows the sign-in welcome screen; the E2E build logged no
// `link_received` line, and the VIEW intent was delivered 0.3 s after the activity was displayed (12:59:54.666 displayed, 12:59:54.983 started), before the JS side had booted. A link that arrives during boot
// is lost to the invite screens here (subflows/sign-in-as.yaml says the same: "the app has booted when the sign-in screen is drawn; only then does the identity link act at once"). The same flow passed on the
// A7 branch (job 157556336901), and the B7 diff to AppRoot.tsx (a Trends tab) touches no link or boot code, so this is a race in the flow, not a B7 regression. The flow now waits for the sign-in screen before
// each link it opens straight after a launch (the first one; the later links are opened on a running app). Nothing else changes; every assertion stays. If it still fails with this wait, treat it as an app
// regression in link handling at boot and look at AppRoot.tsx / the deep-link listener.
//
//   node docs/testing/s5-protected-amendments/amend-a7-invite-wait-for-signin.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-invite-wait-for-signin.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/mobile/STORY-067-accept-invite.yaml';
const old = '# a used link: one generic screen, nothing created\n- openLink: ${USED_INVITE_LINK}\n';
const neu = '# the app has booted when the sign-in screen is drawn; a link that arrives during boot is lost\n- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n' + old;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
