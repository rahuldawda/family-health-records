# STORY-126: one Android check for the smaller pictures

Plan for the android-qa, written by the document-processing-engineer, 1 Jan 2027. Not run. Asked for by the security review before an APK with this step goes out.

## Why
`PictureWork.kt` uses Android's own JPEG decoder and encoder in the isolated PDF process. That code has only run on a desktop JVM with stand-ins. One run on the CI emulator has to show that it works, that a damaged picture does no harm, and that Cancel ends it.

## Where
In the engine self-test of the E2E build, which runs already (`apps/mobile/modules/fhr-pdf/selftest.ts`, screen `EnginesSelfTest.tsx`, CI step "Boot the emulator and run the engine self-test"). No new Maestro flow, no new screen and no new build flag. It needs:
1. Three synthetic files in `scripts/ci/write-engine-fixtures.mjs`, made with `packages/core/test/helpers/heavy-pdfs.ts`: `picture-good` (one page, grey scan at 300 ppi), `picture-damaged` (the same scan with its JPEG samples overwritten from the middle, sizes and end mark kept, next to a good letterhead picture) and `picture-slow` (one scan at 600 ppi). Keep `picture-slow` under 4 MB, because the files travel as base64 in the app.
2. A part `pictures` in `selftest.ts` that calls `engines.prepare` and then `engines.shrink(bytes, { signal })`, and writes the numbers below to the report.
3. The gate in `scripts/ci/check-engines-report.mjs`, with its own test for a missing or wrong `pictures` part.

## The three cases

| Case | Do | Expect |
|---|---|---|
| Good | shrink `picture-good` | `ok`, under half the size, one page; the picture is a JPEG of at least 250 ppi; every colour is grey (red, green and blue within 2 of each other); a second pass answers `nothing_to_shrink` |
| Damaged | shrink `picture-damaged` | the app lives; the damaged picture has its old bytes, or is drawn again within the colour check; the good one is smaller. Then `picture-good` works again, which shows that a new service process starts |
| Cancelled | start `picture-slow`, and after 300 ms do what Cancel does: abort the signal and call `stop()` | the answer comes within 2 s and is not `ok`; 1 s later no isolated process of the app is left (`adb shell ps -A`; look first at how the emulator names it while one runs), and no `engine-*` file is in the cache folder. Then `picture-good` works again |

If `picture-slow` ends in under 300 ms on the emulator, cancel after 50 ms. A cancelled case that finished first has proven nothing and must fail the gate.

Report only numbers and words: case, answer, milliseconds, bytes before and after, width and height, longest time the JavaScript thread was blocked, process ids. For the report, also write down the peak memory of the service process for `picture-slow`, without a limit the first time.

## What it does not show
Times and memory of a real phone, and pictures from a real scanner or camera.
