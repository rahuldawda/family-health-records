# STORY-051 AC2: opening the saved card when the server cannot be asked (Android)

23 Dec 2026. For security-engineer review. Adds to `S5-B3-plan.md`; R4, R6 and R7 there are unchanged.

## Rule
The app opens **saved-copy mode** (lock screen, Home with the emergency entry, the saved cards; nothing else) when
1. a session is stored on the phone, and the copy opens only for that session's account id (a different one wipes, R6.1), and
2. the server has **not refused** it, and
3. the server has **not answered**: the phone has no network, or a request failed, timed out (10 s), or got a 408 or 5xx (for the two gate reads also a 2xx
   that is not JSON, or a 401 or 403 that is not our API's own shape: `{error}` from an Edge Function, `{code, message}` from the database). With a
   still-valid token and a phone that reports a network, a saved copy must also exist; otherwise "Try again" stays.

**Refused** means only: Auth answers a token refresh by naming the session as gone (`refresh_token_not_found`, `refresh_token_already_used`,
`session_not_found`, `session_expired`, `user_not_found`, `user_banned`); a 403 in our own shape; a deletion request (pending or locked); or, on the
re-check, About you not done. A refusal opens nothing and wipes the copy. No stored session at app start also wipes.

### A 401 is a question
A 401 in our own shape, on a gate read or the membership read (STORY-069), forces **one** session refresh and **one** second read:
| Refresh | Second read | Result |
| --- | --- | --- |
| Session named as gone | not made | Refused |
| No answer (network, timeout 15 s, 5xx, 429, anything else) | not made | No answer: nothing is wiped; asked again later |
| Renewed | succeeds | That answer |
| Renewed | 401 again | No answer. Auth has just vouched for the session, so this is not about it (`userIdOf` answers 401 on any failed Auth call) |
| Renewed | 403 in our shape | Refused |

### Only a real refusal removes the stored session
auth-js 2.120.1 retries a refresh that fails without a response or with 500-504 or 520-530; on **every other** failure it deletes the stored session once
the access token has expired: a 429, a 408, a portal page, a gateway 4xx, a 200 without a session (a test shows each). Followed by "no stored session
wipes", that deleted the copy without a refusal. `keepSessionUnlessRefused` (`plain-get-fetch.ts`) closes it: only a new session, or a code above,
reaches the library; any other answer to a refresh is thrown as a failed request.

### What the server returns (local stack, 23 Dec 2026, synthetic accounts)
| Case | Database read (`memberships`, `my_deletion_status`) | `get-about-you` | Refresh |
| --- | --- | --- | --- |
| Expired access token | 401 `{"code":"PGRST303",...,"message":"JWT expired"}` | 401 `{"error":"unauthorized"}` | (renews) |
| Signed out everywhere, or account deleted, token not yet expired | 200 (`[]`, `{"state":"none"}`) | 401 | 400 `refresh_token_not_found` |
| Banned | 200 | 401 | 400 `user_banned` |
| Refresh token used again | - | - | 400 `refresh_token_already_used` |
| Removed member | 200, their new family (`STORY-069.remove-member.int.test.ts`) | - | (renews) |

So a removed member never depends on a 401: the membership read names another family and the phone wipes, as before. `session_not_found`,
`session_expired` and `user_not_found` come from the auth library's `error-codes.d.ts` and were not reproduced.

In this mode no screen, request or action counts as signed in. The app asks again (backoff, at most 60 s); a pass runs the normal gate. Home has Sign out.
When the mode ends by a refusal or a sign-out, the waiting screen is drawn in the same step: the normal Home is never drawn on the way.

**What still leaves the phone in this mode**, and nothing else: the re-check (the two gate reads, and the one refresh a 401 forces); the auth library's own
token refresh; and, on the disclaimer step only, the read or send of the person's own confirmation (none when the phone already holds it). Coming to the
front or back online starts no group read, card refresh, queued acknowledgement or look save; they run once the gate has passed.

The phone's "is a network up" check gets 2 s. No answer counts as no answer: at app start the saved copy opens.

## Threat cases (tested, except T2, an accepted residual; T4 is covered by the STORY-080 AC4 tests)
| # | Case | Must happen |
| --- | --- | --- |
| T1 | Session revoked or account deleted, phone can reach the server | Auth names the session as gone (on its own refresh, or the one a 401 forces), 403 or pending: copy wiped, never opened |
| T2 | The same, but the phone never reaches the server | The copy opens (accepted residual, as THREAT_MODEL 6.6: nothing can tell the phone) |
| T3 | Captive portal or dead network | No answer, whatever status the portal sends: saved copy only, nothing wiped, session kept |
| T4 | Another account's copy on the phone | Wiped before any read |
| T5 | Phone taken while offline | App lock first, as online (R7.2) |
| T6 | Sign-out or "sign in again" in this mode | Copy wiped, stored session deleted at once, without waiting for the network |
| T7 | A refresh still running when the person signs out | Its new tokens are discarded (auth library commit guard); the copy stays wiped |
| T8 | Family data (STORY-088 AC12) | Closed: only rows already in the emergency store are read |
| T9 | Auth outage: our functions answer 401 | No answer: copy and session stay |

## Residual and open
- A member removed by the owner keeps a valid session; the phone learns it only from a group read (on foreground, and after the gate passes). Until then it behaves as in today's offline mode.
- A session Auth reports gone with a code not in the list above is treated as no answer: the copy stays on the phone until a listed code, a 403, a
  deletion status or a membership read says otherwise. A newer Auth version needs the list checked.
- Refused while the access token has not yet expired: the copy is wiped, but the library keeps the stored session until the token expires.
- A 429 or an outage on refresh is retried by the library for up to about 30 s, as a failed request is.
- `THREAT_MODEL.md` D11 and 6.6 say "wipe on 401"; with this rule it is a confirmed 401. The owner of that file should say so.
