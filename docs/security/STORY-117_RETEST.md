# STORY-117: security re-test before auto-accept is switched on

Security engineer, 25 Dec 2026. Code tested: `feat/story-117-switch-on` @ e50b5be4 (its extraction code is the same as `main` @ f2641491), with the server switch on.
Asked for by `docs/architecture/auto-accept-floors.md` section 6. Synthetic data only.

**Result: CHANGES. The switch waits.** Every finding as it was reported, and every variant listed in section 6, is closed. Close variants I made for this re-test are still accepted (H-A, H-B, M-B, and one Low in M-A).

"Device" = synthetic PDFs made for this re-test, read through PDF.js and `readLayouts` with the shipped `thresholds.json`, counting values proposed as `auto_accepted`. 12 control reports with nothing wrong were
accepted, so a hold comes from the one line that differs. "Database" = my own local stack with all migrations, as a signed-in member, rolled back.

| Finding | As reported, and listed variants | New close variants (25 Dec) | State | How re-tested |
|---|---|---|---|---|
| H-A, another sample read as blood | closed: 7 of 7 and 8 of 8 wait | 20 of 54 accepted: abbreviated or joined words for urine, letter-spaced headings, other fluids that are not on the list (bile, tears, sweat, cord blood, bone marrow), the sample named only on the next page or in the page-number line, a line saying that serum was *not* received | **Open, High once on** | Device |
| H-B, half of a test name on another line | closed: 7 of 7 and 5 of 5 wait | the other half indented 30 points or more is not seen; nor is it across a page break | **Open, Medium** | Device |
| M-A, two people in one file | closed: a second page that names only another person waits in 41 of 41 written forms | same name with two dates of birth, or two patient numbers: accepted | Reported cases closed; **new case open, Low** | Device |
| M-B, old or control results | closed: all reported headings and variants wait | 42 headings accepted, for example "Prev. Results", "Older results", a month and year, "QC Level 1", "EQAS" | **Open, Medium** | Device |
| M-C, document type and status | closed | discharge summary, prescription and other: `pending` (`not_lab_report`) | Closed | Database |
| M-D, impossible values | closed: Hb 132 g/dL and fasting glucose 5.4 mg/dL wait | extreme but "possible" values are accepted: that is N6, the width of `possible-ranges.json`, for the doctor's review | Closed; N6 stays open, Info | Device |
| N1, sample named in a long line or below the table | closed | 24 of 24 wait | Closed | Device |
| N2, other ways to write a second name | closed | in the 41 forms of M-A | Closed | Device |
| N3, more words for old results | closed as reported | see M-B | Closed as reported | Device |
| N4, "LDL" 3.4 text heights above | closed | 3.6 heights and more is accepted: known limit | Closed | Device |
| N5, installed apps with older rules | closed | no release and no tag exists | Closed; true only until the first release | Release list |
| N7, the server-off test filtered pending rows | closed: the test now looks for the document's ids in the chart | | Closed | Read; test not run |

Known limits, not blocking: a urine table without any word for urine **and** with a range that is also possible for blood; a page that names the right person and, in an unusual form, also another person.

## The switch itself

Right as written. Proved on the database: the switch is on after the migrations; a viewer, another member and another family cannot insert; a client cannot read or set the switch, and cannot make a stored value
`auto_accepted` by an edit, a bulk edit or an upsert; an impossible number, hidden characters and a client-written `source_summary` are refused or dropped; off and on again works. pgTAP: 4382 tests, and only
the three assertions that `amend-s117-switch-on.mjs` changes fail.

Low: turning the switch off leaves what was accepted in the charts, and there is no written way to take it out in bulk after a parser fault. `service_role` may not update `lab_values`, and the guard refuses
`auto_accepted` to `pending` for the database owner too; only `auto_accepted` to `rejected`, as the database owner, works. Write that statement, with a date limit, next to the off switch.

## What closes the open rows

1. Hold a second table on a page unless a known heading starts it; hold a named sample that is not blood; "not received" does not end a hold.
2. Hold a value of a test that is also done on urine or other fluids when its printed range is not possible for blood (which tests: the clinical specialist).
3. Look for the other half of a name across the whole name column; hold a name that ends in a comma, slash, dash or opening bracket.
4. Hold a file with two dates of birth or two patient numbers.

I tried these four on this code: H-A 0 of 54, M-B 0 of 76 and M-A 0 of 48 accepted, H-B only the known limits. The golden set stays at 107 (web) and 102 (Android) accepted, none wrong, so OD-040 holds. One control
now waits: a second table under a heading with a word the dictionary does not know. The rules run on the device, so they must be in before the first release (N5).

## Earlier confirmations

437fbfc6: H-A, H-B, M-A and M-B as first reported, M-C and M-D. 8bbfc858: the variants listed in section 6. 444522e7: the certain-file rules. N1 to N5 and N7 are confirmed here for the first time.
