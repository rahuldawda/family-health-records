# Page-removal lookalikes (STORY-007)

Synthetic only; made by `fixtures/generator/lookalikes.mjs` (`npm ci && node lookalikes.mjs`). Do not edit by hand.

Rule: a page showing any result (a number, or a word such as "Reactive") is kept. Each document has a normal value page and a case page
(la09, la10: the case page is page 1). `expected.json`: `pages[].kind`, `must_keep`, `results` (what the page shows), `expected_removed_pages`,
`lookalike.shape` and `lookalike.set`. `values` is empty: these are not an extraction answer key.

- `calibration/` (26 documents): may be used while tuning.
- `held-back/` (14 documents, variant b of two of every three shapes): never for calibration or threshold tuning; measure on it only.
