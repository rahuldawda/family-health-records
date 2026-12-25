# STORY-117: security re-test before auto-accept is switched on

Security engineer, 25 Dec 2026. Asked for by `docs/architecture/auto-accept-floors.md` section 6. Synthetic data only.

**Result: APPROVED. The whole set of holds is approved at aa644354, and the way back at fd18571c.** Nothing open blocks the switch. My first approval of the holds, at e2566c19, missed M-B2 and was withdrawn; aa644354 closes
it. What is left is under "Known limits" and "To fix, not blocking".

| Tested | SHA | Verdict |
|---|---|---|
| The switch, `feat/story-117-switch-on` | e50b5be4 | CHANGES at that commit: H-A, H-B and M-B had new variants |
| The holds, `fix/s117-holds` | e09e15fa, then e2566c19 | CHANGES: M-B2 is in these commits. Use them only with aa644354 |
| Ordinary lines and patient numbers, `fix/s117-ordinary-lines` | 21bcce8a, 3541765c | CHANGES: M-B2, which 3541765c makes a little wider |
| The same branch with everything above and below, `fix/s117-ordinary-lines` | aa644354 | **APPROVED**: this is the code to switch on |
| Two columns, and a month without a day, `fix/s117-before-release` (its own PR, after the switch) | d79cf155, then 0bef3c0f | **APPROVED**; the second only adds tests and makes a line with a year beside the page number wait |
| Report titles, `fix/s117-report-titles` (its own PR, after the holds) | 669b4009, then 3861a4d5 | **APPROVED**: 18 titles, each as a whole line above the first table, and long lines of short cells are read |
| More specimen words | 37035f9f | **APPROVED**, read and run together with 3541765c: it only adds holds |
| The way back, `fix/s117-way-back` | fae6d05c, then fd18571c | **APPROVED** |

Order: the holds and the way back go in before the switch or together with it. Merging the switch migration turns it on in the hosted database. The holds run on the device, so they must be in before the first release.

## What blocks, and what is a known limit

A finding **blocks the switch** when all three are true:

1. the words stand where a laboratory states the sample, the person or the period: a heading, a label, the patient's block, or directly above or beside the table;
2. nothing else stops the value: not its printed range, its unit, a second date, a second name or the possible-range check;
3. one departure from an ordinary report is enough, not two together.

Otherwise it is a **known limit**: it is written here, it does not block, and no more wordings are searched for. The harm of a limit is a wrong value in a chart that is marked "Unverified", can be corrected by a
person, and can be sent back in bulk by the operator. A limit becomes a finding again if a real report shows it. How often laboratories print a form is my judgement; it was not measured.

## Results

"Device" = synthetic PDFs read through PDF.js and `readLayouts` with the shipped `thresholds.json`, counting what is proposed as `auto_accepted`. "First set" = the variants made for e50b5be4. "Fresh set" = written for
e09e15fa and not seen by its author; both sets were run again on e2566c19 with the same counts. "Database" = my own local stack with all migrations.

| Finding | First set: e50b5be4, then e2566c19 (again on aa644354: the same or fewer) | Fresh set on e2566c19 (again on aa644354: the same or fewer) | State |
|---|---|---|---|
| H-A, another sample read as blood | 20 of 54 accepted, then 0 | heading, label or cover: 1 of 83 ("Sample: Random", which can be blood). In or under a row: 0 of 40. Below the table: 1 of 11. Only on the next page, without the words sample, specimen or material: 11 of 11 | Closed; the last two are limits |
| H-B, half of a test name on another line | 3 of 35 on e2566c19, each a different row that is right | 0 of 60 wrong | Closed |
| M-A, two people in one file | 0 of 48 and 0 of 41 on e2566c19 | names: 2 of 54, the same name with and without "Mrs." Patient numbers and birth dates: 2 of 12 | Closed; one Low below |
| M-B, old or control results | 42 headings accepted, then 0 of 76 | heading over a table: 5 of 58, all ordinary title words such as "Annual". Divider page: see below | Closed; dividers are a limit |
| M-C, document type and status | closed on e50b5be4 | not repeated | Closed (Database) |
| M-D, impossible values | closed; N6, the width of `possible-ranges.json`, is for the doctor | unchanged | Closed; N6 Info |
| N1 to N5, N7 | closed on e50b5be4 | N1 again: 0 of 24 | Closed; N5 is true only until the first release |

Controls with nothing wrong: 12 of 12 accepted. Golden set: 107 of 160 accepted on web, none wrong (run by me); 102 on Android is document-processing's figure. OD-040 holds.

**Labels and materials (e2566c19).** A label for source, fluid, site or type of material that does not say blood holds the file, and so does a line that is only a material. New variants: 10 of 81 labels and 1 of 60
materials accepted, all of them below the table or on a later page, never above it; that is the first limit below. Words still missing from the specimen list are data that the clinical specialist is completing, not a fault of the rule.

**Divider pages.** A divider with unknown words holds the pages after it until one prints a known heading or a blood sample above its own table. That is enough. When the old page prints its own, different date, the whole
file waits, in 12 of 12 tests. What passes is an old page that has a known heading **and** no date, or the same date: two departures, so a limit.

## M-B2, Medium: closed at aa644354

One known part made a whole line known. An old or control heading on the same line as a blood sample label was therefore not seen, above the table and between two tables: 80 of 80 such lines were accepted on e2566c19 and
3541765c. Many reports print the heading at the left and the sample at the right, so it blocked. aa644354 changes this for every recogniser, not only the sample label.

| Test | e2566c19 | 3541765c | aa644354 |
|---|---|---|---|
| Old or control heading beside a blood label | 80 of 80 accepted | 80 of 80 | **0 of 80** |
| 30 known lines, each with 32 new additions (old, control, person, sample), 8 ways to join them, 6 places | 7363 of 46080 | not run | **767 of 46080** |
| The new additions in the head of a table, in a row's name or beside its value | 34 of 315 | not run | **0 of 315** |
| The new additions alone on a line | 0 of 192 | not run | 0 of 192 |
| The ordinary forms of 3541765c with something added, above, under a heading or between tables | 30 of 6699 | 161 of 6699 | **0 of 6699** |

The 767 come from three kinds of text that are free by nature: words after "received at ..." in a sentence about the sample (368), words after a doctor's name (243), words before the laboratory's name, only above the first
table (135); and 21 are "Mar-25" beside a full date. They are limits, for the reasons below.

## The ordinary lines

2 of 21 ordinary additions wait instead of 12. 54 lines of that test are accepted at aa644354 and waited at e2566c19. None meets the blocking test: 50 are harmless as they stand (a method, a barcode number or an empty barcode label, an ISO
year, "Reference Path Labs" as the place of processing), and 4 are the "Prev." beside a long sentence at the foot of a page or on a page without results, which is a limit.

## Lines of two or more cells (d79cf155)

A line is now also known when every cell of it, set apart by a gap of 20 points or more or by a "|", is known on its own where it stands. It loosens one thing, so I attacked the way cells are cut: 52 phrases for old results, control
material, another person or another sample, cut at each word, with gaps of 12 to 60 points and with bars, alone and mixed with 12 known cells, in seven places; labels with their value in the next cell; and two tables side by side.

| | aa644354 | d79cf155 |
|---|---|---|
| Attack lines accepted, of 95540 | 294 | 355: 97 new, 36 closed |
| Same, for a phrase about old results or another sample cut into cells and nothing else on the line | 0 of 2926 | 0 of 2926 |
| Two tables side by side, an unknown heading over one | 0 of 156 | 0 of 156 |
| Plain pairs of ordinary lines that wait, in the test of 3541765c | 357 | 0 |

One unknown cell always holds the line, so only phrases whose every piece is known can pass. None of the 97 meets the blocking test. 82 are "Reference Laboratory Results" or "Outside Laboratory Report" pulled apart by a column gap: they name a
laboratory, not an old result, a person or a sample. 11 are a year printed close before the page number, which a page number already covered. 4 are a name run together with the laboratory's name. Cells known only above the first table
still hold between tables. The earlier probes accept nothing new.

**"Previous: 10 - 20" under a row** is never stored as the limits of the row and never makes it High or Low: 0 of 180 lines (five wordings, six positions, with and without a range of its own) on 0bef3c0f. In some positions the row loses its own
limits instead, which is safe.

## Report titles (669b4009, 3861a4d5)

The four titles behave as "Laboratory Report" already did, and no more. With 43 phrases for old results, another person or another sample beside, above or under them, in 11 places: 0 of 32766 newly accepted. The earlier probes accept nothing new.

3861a4d5 adds the safe titles below, except Clinical Report, which clinical keeps out. 0 of 114681 lines with a phrase for old results, another person or another sample are newly accepted.

Other titles, only as a whole line above the first table. Safe: Lab Test, Medical Test, Diagnostic Test, Diagnostics, Diagnostic Lab, Medical Lab, Medical Laboratory, Clinical Laboratory, Pathology Lab, Lab Investigation,
Clinical and Health Check-up Report, Lab Results, (Department of) Laboratory Medicine. Not safe: Consolidated Report (several days or samples may be in one table) and Original Report (another version exists). Not useful: Patient Lab Report and
Patient Test Report, which the second-person check stops anyway. Online Report: only if a real report needs it.

## Known limits

- A sample other than blood that is named only on a later page, or only below the table, in words that no rule reads as a label or a sample sentence, when the printed range is also possible for blood.
- A urine table without any word for urine and with a range that is also possible for blood. "Sample: Random" is read as blood.
- An old or control page behind a divider page, or announced in a full sentence on a page without results or at the foot of a page, when it prints no other date.
- "Outside Lab", "Other Laboratory" and similar as the first line of a page, over the patient's block, is taken as the laboratory's name.
- Another person's name directly before the laboratory's name, above the first table, also with a column gap or a "|" between them.
- The same name with and without a title, or with a different sex and nothing else; two telephone numbers.
- Free words inside an address, a laboratory's name or a doctor's name, or after "received at". Words for old results, control material, titles and body materials are refused there. What is left needs an unusual word **and** an unusual
  place for it: two departures.
- Text in the range column right under a row is refused by a word list only. It would have to be a heading printed in the range column, close under a row: two departures.
- A long sentence at the foot of a page or on a page without results is not read, also with "Prev." beside it. The old page behind it would have to print no other date: two departures.
- A letter in a barcode number, such as "U1234". A barcode is where a laboratory states a number, not the sample.

## To fix, not blocking

- **Low, closed at 3861a4d5.** At the foot of a page and on a page without results, the limit of 60 characters was measured on the whole line, so short cells that add up to more were not read. Each cell is now measured. It only adds holds:
  0 of 398241 earlier cases newly accepted on the change alone. One cell of more than 60 characters is still not read (the limit about long sentences).
- **Low, closed at d79cf155.** "Sample Date: Jan 2025" (a month without a day) between two tables was taken as a number at aa644354. It waits again.
- **Low, closed at 0bef3c0f.** A year beside the page number ("2024 Page 1 of 2") was dropped before the rest of that line was checked. The line now waits.
- **Low, optional.** On a page without result rows, let "previous", "prev.", "old", "past", "earlier", "last year", "QC" and "EQAS" hold to the end of the file, as `RE_PREVIOUS_OR_CONTROL` does. Not a month and year, "Annexure" or
  other unknown words: covers print those.

## Cost, for the team lead and the owner

Real reports will be accepted less often than the golden set shows. On e2566c19, 12 of 21 ordinary additions made both values wait; on aa644354 2 do (a slogan, "Centre: ..."), and so do "Collection Site: ..." and "Source: OPD"; a urine
page with a sample label holds the blood pages of the same file. That is safe: the values go to "Values to check". A method line made them wait before these rules too. Measure on real reports, on the owner's computer, before promising a share.

## The switch itself

Right as written (e50b5be4). It is on after the migrations; a viewer, another member and another family cannot insert; a client cannot read or set the switch, and cannot make a stored value `auto_accepted` by an edit, a
bulk edit or an upsert; an impossible number, hidden characters and a client-written `source_summary` are refused or dropped; off and on again works.

## The way back

Proved on the database at fd18571c: only the database owner can call it (anonymous, signed-in and server roles are refused); a value that a person confirms at the same moment is left alone, and a correction that comes second is
refused as changed meanwhile; a report moved to Trash first is skipped, and a move to Trash that comes second waits; the switch inside it does not stay on after success or an error; a member of another family sees nothing
of it; dump and restore keep the record. The restore check counts schema `app` (20 of 20 tests). pgTAP: 4411 tests, and only the three assertions that `amend-s117-switch-on.mjs` changes fail. Run it again after a report comes back from Trash.

Migrations `20261222110000` and `20261222111000` must merge together: otherwise the switch is on for a time without a way back, and a value accepted in between is recorded with the time of its report.

## Earlier confirmations

437fbfc6: H-A, H-B, M-A and M-B as first reported, M-C and M-D. 8bbfc858: the variants listed in section 6. 444522e7: the certain-file rules. e50b5be4: N1 to N5 and N7.
