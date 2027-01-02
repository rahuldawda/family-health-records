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

## As built (android-qa, 2 Jan 2027; not run on an emulator yet)
The cases are in `apps/mobile/modules/fhr-pdf/picture-check.ts` (called by `selftest.ts`), the gate in `scripts/ci/check-pictures.mjs` (called by `check-engines-report.mjs`), the files in `packages/core/test/helpers/picture-check-pdfs.ts`. What differs from the plan:
- **Cancel comes at 40% of the time that the same picture took just before**, counted from the start of the service call, not after 300 ms. A fixed time could fall before the decoder starts or after it ends. So `picture-slow` runs twice: once to its end (time and memory), once cancelled.
- **The processes are watched from outside.** The app cannot see its isolated service, so `scripts/ci/watch-picture-process.sh` runs on the emulator, and `scripts/ci/picture-processes.mjs` adds what it saw to the report. The gate also fails when the watcher did not see the process and its `engine-*` file *while* the picture was worked on, because "nothing is left" would then mean nothing. That the process has a user `u0_i<n>` and the app's id in its name is an assumption; the first run shows it.
- **Cancel must have stopped the work:** the call for the picture ends with `timeout`, not with a picture, and the process is gone sooner than the rest of the work would have taken.
- **Colours and likeness** are read from the page as the isolated PDFium draws it, 400 dots wide, before and after. No part of the page may change by more than 10, which is the product's own limit for a tile.
- The limit for a blocked JavaScript thread (3000 ms) holds here as for every other file.
- **Memory:** a 600 ppi page is opened at half its size. One just under 500 ppi is opened whole and may take more; that is not measured.

## What it does not show
Times and memory of a real phone, and pictures from a real scanner or camera.
