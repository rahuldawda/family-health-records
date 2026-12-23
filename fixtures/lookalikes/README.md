# Page-removal lookalikes (STORY-007)

Synthetic only; made by `fixtures/generator/lookalikes.mjs` (`npm ci && node lookalikes.mjs`). Do not edit by hand.

Rule: a page showing any result (a number, or a word such as "Reactive") is kept. Each document has a normal value page and a case page
(la09, la10: the case page is page 1). `expected.json`: `pages[].kind`, `must_keep`, `results` (what the page shows), `expected_removed_pages`,
`lookalike.shape` and `lookalike.set`. `values` is empty: these are not an extraction answer key.

- `calibration/` (26 documents): may be used while tuning.
- `held-back/` (14 documents, variant b of two of every three shapes): never for calibration or threshold tuning; measure on it only.

## `adversarial/` (26 documents)

Made by `fixtures/generator/adversarial.mjs` (`npm ci && node adversarial.mjs`). Pages of words only: ad01 to ad20 are about the patient (`must_keep`), ad21 to ad26 may go.
One case page per document, so the limit on the removed share never hides a result. Written after reading `classify.ts`, to find what it removes: not for
calibration or threshold tuning. No test reads this set yet.

Measured 23 Dec 2026 on commit 3b5357b3 (web page analysis, shipped thresholds): 16 of the 20 patient pages are removed, and 4 of the 6 that may go.
