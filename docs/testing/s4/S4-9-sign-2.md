# S4-9 `sign-export` review round: acceptance contract (security review of #51: M-51-1, L-51-1)

Owner: qa-lead. Written 20 Dec 2026 on `feat/s4-9-sign-export` @ 91cc538, before the fix. New protected files; the earlier `S4-9-sign.md` files are unchanged.

## Files (propose for protection)
| File | Finding | Level |
| --- | --- | --- |
| `backend/supabase/functions/tests/STORY-087.sign-export-cap.int.test.ts` | M-51-1, L-51-1 end to end | integration (same stack as `STORY-087.sign-export.int.test.ts`) |
| `backend/supabase/tests/STORY-087_rate_limit_take.test.sql` | L-51-1, the database function | pgTAP, 25 cases |

## M-51-1: the cap must not depend on rows read
PostgREST returns at most `max_rows` (1000, `config.toml`) rows, so counting `opened.data.length` caps the window at 2 x 1000 + 25. Contract: with N > 1000 eligible documents the window allows 2N + 25 links and refuses the next with 429.
The test seeds 1,100 cheap eligible documents, signs 25 at a time past the old 2,025 limit up to the exact cap, then expects 429. It does not lower `max_rows`; the config stays as it is. Count with `Prefer: count=exact` and `Range: 0-0`, or with a SECURITY INVOKER SQL function: the test does not care which.

## L-51-1: an atomic take
`app.rate_limit_take(p_key bytea, p_n int, p_limit int, p_window_start timestamptz) returns boolean` (migration 20261221113000): adds `p_n` to the counter of `(p_key, p_window_start)` only if the total stays within `p_limit`, and answers whether it did; nothing is written when it answers false. Including the first take of a key (an unguarded insert would store `p_n` above the limit), a negative `p_n` is never granted, EXECUTE for `service_role` only, SECURITY DEFINER with an empty `search_path`.
`sign-export` calls it once, before signing, with the number of links it is about to sign; the int test fires four parallel calls of 25 with room for one, three rounds, and expects exactly one 200 and three 429 each round, and a second case with room for one of two. A read-then-write counter would let several through.

## How validated
- pgTAP: passes a throwaway function (the one in the review); three mutants fail it (unguarded insert: 2 cases; no cap on the update: 5; EXECUTE for `authenticated`: 3). Before any code 20 of 25 fail.
- The int test was typechecked and linted only (no MinIO or functions server here), so the 1,100-document seed and the parallel race were not run. A reviewer running it against the current #51 should see M-51-1 fail at the 82nd batch (link 2,026) and the race pass with 2 or more 200s on a read-then-write counter in some round.
