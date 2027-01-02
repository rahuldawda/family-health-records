# ADR-015: Smaller PDFs on the device

Status: DRAFT, 1 Jan 2027 (team lead owns ADRs). Author: document-processing-engineer. Reviewer: security-engineer.
Story: STORY-126. Owner decision OD-058, which replaces OD-028 (no recompression). Takes the place of Appendix A of `docs/architecture/DOCUMENT_PIPELINE.md` for PDFs.

## Context
A laboratory's PDF is often born-digital text over a full-page letterhead picture, repeated on every page. The pictures are nearly all of its size. Scans are one picture a page. The owner wants the app to make both smaller without a visible loss.

## Decision
After the active content is out (SR-40) and blank pages are gone, one more step runs on the device:
1. Objects that are equal byte for byte are kept once. Unpacked, ASCII85 and hex streams are packed with Flate. Nothing is lost by this.
2. A picture with more detail than the floor is written again as a baseline JPEG at the floor.
3. The result passes the same output check as the strip, and the PDF engine must find the same pages and the same text. Otherwise the cleaned file is kept as it was (OD-013), labelled "Not optimised".

| Setting (`SETTINGS` in `packages/core/src/pdf/shrink.ts`) | Value | Why |
|---|---|---|
| Picture over at least 25% of a page | 250 ppi, quality 80, resized with Lanczos-3 | no difference to be seen at 100% and 200% zoom (below) |
| Smaller picture (logo, signature, bar code) | 300 ppi, quality 90 | little to gain, and edges matter |
| A large picture with a camera's shape (4:3, 3:2, 16:9, within 1%) | floor x 1.25 | a photo of a page shows the paper smaller than the picture. Measured: below |
| Written again only from | 1.15 x the floor, each side with its own floor | below that a picture keeps every byte (STORY-126 AC4) |
| Used only when it saves | 25% and 4 KB; streams under 8 KB are skipped | never a second loss for nothing |
| Largest picture opened | 40 million pixels, no side over 16,384 | A4 at 600 ppi is 35 million. A line of 40,000,000 x 1 took 1.6 GB (security review M1) |
| JPEG with more than 20 scans | not opened | a usual progressive one has about 10; 300 kept a decoder busy for over 25 s (L1) |
| No new picture after | 12 s; the whole step ends at 20 s | the limits of the strip. A long scan on a slow phone is then only partly smaller |

One floor serves letterheads and scans alike.

## Which file is read
Text, positions and values are read from the **stored** file, the small one. Only the metadata comes from the picked file. For a born-digital page this changes nothing: its text layer is the same, and that is checked. **v1 has no text recognition** (slice 6), so today no value is read from a picture. When recognition comes, it should read the picked file while that is still on the device, and not the small picture: see "Golden accuracy" below.

## Evidence (synthetic pages only)
**What the eye sees.** How much of the sharpness of edges is kept, seen at 96 ppi (100% zoom), 192 (200%) and 384 (200% on a sharp screen):

| Picture | 200 ppi, q75 (first draft) | **250 ppi, q80, Lanczos** | Size before and after |
|---|---|---|---|
| Text of 5 to 9 points, 300 ppi colour | 93, 85, 69% | **98, 98, 93%** | 4.15 to 1.06 MB |
| The same at 600 ppi, grey | 93, 84, 47% | **99, 97, 66%** | 15.63 to 0.72 MB |
| ECG strip on a red grid | 94, 87, 71% | **99, 99, 94%** | 5.02 to 1.60 MB |
| Ultrasound picture, half a page, below the floor | 98, 94, 84% | **100%, unchanged** | 0.68 to 0.54 MB (lossless part) |
| Scanned ultrasound print | 96, 89, 81% | **100, 99, 96%** | 3.03 to 0.79 MB |
| Phone photo placed on an A4 page | 97, 86, 66% | **99, 99, 97%** | 3.10 to 1.03 MB |

Crops were also looked at side by side. At 200 ppi digits are softer and the ECG grid turns pink; with the chosen setting neither was seen. 200 ppi at quality 85 was as soft as at 75: the resolution and the plain averaging cost the sharpness, not the quality. Full 300 ppi at quality 80 kept 99% and more, at 1.6 to 2.2 MB a page.

**Photo rule.** Without it the same photo keeps 89% of its edges at 384 ppi in place of 97%, and is 0.66 in place of 1.03 MB. Digits of 5 points and all codes were read either way, so the rule is for the eye.

**Machine reading.** Tesseract found every 5 to 9 point word, and ZXing every bar code (from 0.19 mm) and QR code, before and after. At 150 ppi the 0.19 mm bar code was lost.

**Golden accuracy.** On today's fixtures it is the same before and after: born-digital files keep their text layer, and the pictures of the scanned PDF fixtures (fx21, fx34 and their degraded versions, 108 to 180 ppi) are below the floor and keep every byte.

To see what a later text recognition would lose, the 26 digital fixtures with values were printed and scanned in software at 300 ppi (four sets with their own tilt and noise, and one set at 62% of the size), read with Tesseract, and given to the parser as it is:

| | Scan as it was | 250 ppi, q80 (chosen) | 300 ppi, q80 (not resized) | 250 ppi, q92 |
|---|---|---|---|---|
| Numbers read, full size (3,684) | 93.1% | 93.4% | - | - |
| Numbers read, small print (921) | 94.9% | 93.5% | - | - |
| **Values found by the parser, full size (640)** | **67%** | **56%** | 54% | 57% |
| Values found by the parser, small print (160) | 68% | 71% | - | - |

**So there is a loss for later recognition, and a higher floor does not take it away.** The digits are read as well as before, but in all four full-size sets the parser found fewer rows. Writing the picture again costs them, whatever the size or quality. Part of it is Tesseract reading the ruled lines of a table as words, which the parser takes for unknown headings; dropping words of low confidence, or enlarging the picture first, did not close the gap. The parser was never fitted to recognised text, so the absolute figures say nothing about a finished recognition. ML Kit was not measured.

**Advice for slice 6:** recognise the picked file, before this step, while it is still on the device; repeat this table with ML Kit before deciding anything else.

**In Chromium**, in the web app's own workers (a development server, so without the production content security policy; the machine was shared and very busy, load 30 to 50, so the times are high):

| Synthetic file | Before | After | This step |
|---|---|---|---|
| many pages, each with its own letterhead JPEG | 39.75 MB | 0.23 MB | 7.7 s |
| 3 pages, Flate letterheads | 14.83 MB | 0.19 MB | 5.2 s |
| 5 grey scans | 12.34 MB | 3.40 MB | 12.0 s |
| 5 colour scans with a text layer | 12.70 MB | 5.44 MB | 13.9 s |
| text and scans mixed | 7.29 MB | 3.66 MB | 9.3 s |
| one 600 ppi scan | 15.63 MB | 0.72 MB | 5.6 s |

**Limits.** 200 pages that share 80,000 objects: longest time without a pause 0.6 s (20.2 s before), finished in 14 s; Cancel at 0.8 s ended it at 2.5 s, because reading and parsing the file itself cannot be stopped. 40,000,000 x 1: left alone, no extra memory.

**A file refused as "unreadable" once in a test run.** The strip never ran. The browser could not fetch the code of a worker (`ERR_NETWORK_CHANGED`), because the computer's network interfaces changed at that moment; that run fits the start of Docker on the same machine, which was not logged for it. It is not a time limit: 75 of 75 runs on one overloaded core were fine, and a time limit has its own answer. Interfaces that come and go caused it again in 3 of 20 runs. Nothing was stored, and the person was told that the file could not be opened, which is wrong. The web app now starts such a worker again, up to two times: the same fault came up in 10 of 40 runs and all 40 files went through. When it still fails, the old message remains.

**Not measured:** real scanners and phone photos, ML Kit, Firefox, WebKit, and any time or memory on Android. The Android picture code was run on a desktop JVM with stand-ins for Android's Bitmap and gives nearly the same picture as the web code (PSNR between the two 48 to 57 dB, and 36 dB for a 600 ppi page, which Android's decoder halves first). It never ran on a phone or an emulator; the check to do so is planned in `docs/testing/STORY-126-android-picture-check.md`. So this stays a draft.

## What is left alone
CMYK, palettes, 1-bit pictures and stencils, colour-key masks, soft masks that really are transparent, unusual Decode arrays, Separation, DeviceN and Lab colour, JPEG 2000, JBIG2, CCITT, 16-bit pictures, and a JPEG that does not match its dictionary or is cut short. ICC profiles are kept. On Android, grey pictures with an ICC or CalGray space are also left, because its encoder always writes three channels. On a page that is not fully understood (patterns, inline pictures, Type 3 fonts), every picture counts as a small one drawn over the whole page: 300 ppi, quality 90.

## Options
- **No object streams.** They would save a little more (not measured), but the SR-40 output check could no longer read the file's names directly.
- **Web: the browser opens the JPEG, our own code resizes and writes it.** Grey stays grey, the ICC profile stays right, and every browser gives the same result. It needs no WebAssembly, so the content security policy stays. A browser that alters canvas pixels against fingerprinting is noticed, and the picture is left.
- **Android: BitmapFactory and Bitmap.compress in the isolated PDF process.** The app's process never opens the picture.
- **A WebAssembly encoder or a PDF tool in WebAssembly:** refused, needs `wasm-unsafe-eval`.

## Consequences
- The strip's output check is now a function that both steps use, and it opens equal streams once. Files with a repeated Flate letterhead are no longer refused as too large. Two or more *different* full-page 300 ppi Flate pictures still pass its 50 MB limit and are refused, as before.
- "Not optimised" now also shows when this step fails, or when every picture it tried failed.
- The picture decoders of the browser and of Android now meet pictures from unknown files: reviewed by the security-engineer on 1 Jan 2027 (findings M1, M2 and L1 to L5 are fixed, re-check pending).
