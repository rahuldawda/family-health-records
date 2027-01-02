# BUN or urea: what the printed range shows

Clinical-data-specialist, 1 Jan 2027, for the reader (STORY-124). Some laboratories may print "BUN" and report urea. In mg/dL urea is about 2.14 times BUN, so a wrong name gives a wrong number.

**No range proves BUN for certain.** The ranges of the two tests overlap between about 20 and 30 mg/dL. The rule accepts only ranges that we found for BUN and did not find for urea in India, and everything else waits.

## The rule

It applies to a row named BUN, in mg/dL, in digital text, that passes every other check of STORY-124 (exact name, two limits on the row, value inside them, no mark). Scans wait as before.

| Printed range | Verdict | What the reader does |
|---|---|---|
| high limit 17.93 to 20, any low limit | BUN | accept |
| low limit 8 or less, and high limit over 20 up to 25 | BUN | accept |
| high limit 33.47 or more | not BUN, most likely urea | wait (`range_scale`, as today) |
| everything between: a low limit over 8 with a high limit over 20, or a high limit over 25 and under 33.47 | open | wait (`lookalike`) |
| one limit only, no range, or words in the range (pregnancy, trimester, child) | open | wait (`lookalike`) |
| high limit under 17.93 | probably a range in mmol/L | wait (`range_scale`, as today) |

Limits count as printed; 8.0 is 8, and 25.0 is 25. A row that waits is never filed as urea by itself: the person chooses.

**In mmol/L nothing changes.** One mole of urea is the same amount under both names.

## When the report prints both

This check is stronger than any range. Compare each BUN with each urea of the same file, both plain numbers, after bringing both to mg/dL. They agree when

`|urea - 2.14 x BUN| <= half a step of urea + 2.14 x half a step of BUN + 1% of urea`

A step is the last printed digit: 1 for "14", 0.1 for "14.0".

- **They don't agree** (the same number twice, for example): both rows wait, `lookalike`, whatever their ranges. One of the two names is wrong and we can't say which.
- **They agree:** the BUN is a BUN, also with an open range. The reader may accept it then, if the value lies inside its range. This part is optional.

## Examples

| Row | Result |
|---|---|
| BUN 14, 6 - 24 | accepted |
| BUN 18, 8 - 20 or 10 - 20 or 7.0 - 18.7 or 7 - 25 | accepted |
| BUN 18, 10 - 33 or 9 - 33 or 13 - 31 or 10 - 25 or 13 - 27 | waits |
| BUN 18, 7.0 - 30.0 or 8 - 26 | waits, though it may well be BUN |
| BUN 18, 15 - 40 or 17 - 43 or 10 - 50 | waits, as today |
| BUN 14, 6 - 24, and Urea 30 in the same report | accepted |
| BUN 24, 6 - 24, and Urea 24 in the same report | both wait |

## Sources

All opened on 1 Jan 2027 in the PubMed Central open-access dataset (`https://pmc-oa-opendata.s3.amazonaws.com/<id>.1/<id>.1.txt`). The limits only tell the two tests apart. They never judge a result.

| BUN, mg/dL | Where |
|---|---|
| 5 - 20 | PMC9872924 (Indian J Nephrol) |
| 5.0 - 21.0, 5.6 - 19.7, 10 - 20 | PMC3979652, table 3 (Botswana; the last is a hospital in the USA) |
| 6 - 19.8 | PMC10506191 |
| 7 - 20 | PMC13561680 |
| 8.0 - 20.0 | PMC4711340 |
| 8 - 24 | PMC8375157 |
| 6 - 25 | PMC12880449 |
| 7 - 25 | PMC10970516 |
| 7.0 - 30.0 | PMC3979652, table 1 (open under the rule) |

| Urea, mg/dL | Where |
|---|---|
| **10 - 25**, children of 1 to 10 years | PMC4975168, table 3 (3,202 people in a city in India) |
| 14 - 34 (11 to 20 years), 19 - 40 (21 to 30), up to 34 - 68 (men of 71 to 80) | the same |
| **13 - 31**, women of 18 to 40 | PMC10335651 (India) |
| 11 - 31 | PMC10264108, quoting a study from Chennai |
| **9 - 33** | PMC2276223 (normal range of a hospital in South India) |
| 15 - 40 | PMC13069810 |
| 8.0 - 27.8 women, 7.1 - 20.8 pregnant, 7.5 - 24.9 together | PMC9148174 (Ethiopia) |
| 5.4 - 24.7 pregnant | PMC12167099 (DR Congo) |

So 25 and 8 are not round guesses: 25 is the highest BUN limit we found below 30, and no Indian urea range that we found starts at 8 or less. A high limit of 20 or less was found for BUN only; the lowest for urea is 20.8.

**The sources disagree** on the top of BUN (20 to 30). The dictionary's `range_scale` window stays as it is; it only tells mg/dL from mmol/L and can't tell BUN from urea.

## What is left

- **Pregnancy.** Urea falls, and its range (5.4 - 24.7, 7.1 - 20.8) then looks like a BUN range. Urea printed as "BUN" with such a range is accepted unless the report prints urea too. Both the wrong name and that range would have to meet; we have no number for how often.
- **The name "BUN" on a urea result.** We found no report or article that shows an Indian laboratory doing it. The danger is assumed, not measured.

## Not verified

- Ranges seen only in search results, because the network blocks the sites: BUN 6 - 21 (Mayo Clinic Laboratories), 8 - 23 over 60 years (1mg), men 8 - 20 and women 7 - 17 (Medanta); urea 10 - 30 for infants (Redcliffe), children 0.8 - 5.5 mmol/L (NHS), women under 40 13 - 27 (PMC4062657, not in the open dataset). None was used for a limit. All fit the rule or wait.
- BUN 7 - 17 waits today, because its high limit is under 17.93. It may be common for women in India. Opening this needs a source we can open.
- The 1% in the comparison is ours, for laboratories that use 2.14, 2.1428 or 0.467.

## What it costs

No BUN row of the synthetic reports with a range starts to wait (8 - 20, 6 - 24, 7 - 20). New waiting rows are BUN with a high limit of 26 to 33, or with a low limit of 9 or more and a high limit over 20.
