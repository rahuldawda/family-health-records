# STORY-051 AC2: opening the saved card when the server cannot be asked (Android)

23 Dec 2026. For security-engineer review. Adds to `S5-B3-plan.md`; R4, R6 and R7 there are unchanged.

## Rule
The app opens **saved-copy mode** (lock screen, Home with the emergency entry, the saved cards; nothing else) when
1. a session is stored on the phone, and the copy opens only for that session's account id (a different one wipes, R6.1), and
2. the server has **not refused** it, and
3. the server has **not answered**: the phone has no network, or a request failed, timed out (10 s), or got a 408 or 5xx (for the two gate reads also a 2xx
   that is not JSON, as a captive portal sends). With a still-valid token and a phone that reports a network, a saved copy must also exist; otherwise "Try again" stays.

**Refused** means: the token refresh is rejected (the auth library then deletes the stored session), or a gate read answers 401 or 403, a deletion
request (pending or locked), or, on the re-check, About you not done. A refusal opens nothing and wipes the copy. No stored session at app start also wipes.

In this mode no screen, request or action counts as signed in. The app asks again (backoff, at most 60 s); a pass runs the normal gate.

## Threat cases (tested, except T2, an accepted residual; T4 is covered by the STORY-080 AC4 tests)
| # | Case | Must happen |
| --- | --- | --- |
| T1 | Session revoked or account deleted, phone can reach the server | Refresh rejected or 401/403/pending: copy wiped, never opened |
| T2 | The same, but the phone never reaches the server | The copy opens (accepted residual, as THREAT_MODEL 6.6: nothing can tell the phone) |
| T3 | Captive portal or dead network | No answer: saved copy only. A portal answering 401/403 wipes (fail closed; the next sync saves again) |
| T4 | Another account's copy on the phone | Wiped before any read |
| T5 | Phone taken while offline | App lock first, as online (R7.2) |
| T6 | Sign-out or "sign in again" in this mode | Copy wiped, stored session deleted at once, without waiting for the network |
| T7 | A refresh still running when the person signs out | Its new tokens are discarded (auth library commit guard); the copy stays wiped |
| T8 | Family data (STORY-088 AC12) | Closed: only rows already in the emergency store are read |

## Residual and open
- A member removed by the owner keeps a valid session; the phone learns it only from a group read (on foreground, and after the gate passes). Until then it behaves as in today's offline mode.
- Unchanged: an auth refresh answered 429 or a non-JSON 4xx deletes the session (library behaviour).
- A gate read that answers 401 for a reason other than a refusal also wipes (fail closed): the Edge Functions answer 401 on any failed call to Auth,
  a 5xx included (`userIdOf` in `_shared/rest.ts`, a backend follow-up), and a phone clock that is far behind can send an expired token. The next sync saves again.
