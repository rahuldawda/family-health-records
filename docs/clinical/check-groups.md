# Check page: which waiting rows are read clearly

Clinical-data-specialist, 1 Jan 2027, for STORY-127. It answers the note in `wait-reason.ts` ("the clinical reviewer confirms this list").

**Clear** means that the name, number, unit and range on the screen are what the page prints, and that only our lists, or a check we can't make, hold the row. It goes into a group of 8. **Doubtful** means that one of those may be wrong, or that the row may belong to another test, person, day or sample. It gets a tick of its own. Nobody skips a clear row: the person still looks at all 8.

## Rules before the table

1. **The new clear reasons count only on a digital page** (`document_pages.text_source` is `text_layer`). On a scan the same reason means that one check is missing and letters may be misread too: `TLC` and `ALC` differ by one letter. There the row is doubtful. `not_digital` stays clear, because such a row passed every check we have.
2. **The most doubtful reason wins.** One code is stored, and the first one found hides the others. A row is clear only if none of these is true as well:
   - the whole file has a doubt (`two_people`, `two_dates`, `other_sample`, `two_values`, `page_not_certain`). Today `waitReasonOf` returns `hold` before `file_hold`, so a row of a file with two patients can arrive as `no_possible_range`;
   - the result has a sign (`<`, `>`). Today `unitless` hides it;
   - the value lies outside the possible range. Today `on_strict_limit`, `range_in_words` and `range_with_unit` hide it;
   - a test without a unit has a printed unit that its entry does not list. Today `unitless` hides it, and it is how an INR row with seconds would look.
3. **A result in words that one lost word turns round keeps its own tick**, whatever its reason: "Non-reactive" and "Reactive", "Positive" and "Negative". These are the tests of "Serology" and "Fever profile", blood group, Rh type, ANA and HLA-B27. Urine and smear words may go in the groups.
4. A code that is missing, or that the build does not know, is doubtful.

## Each reason

| Reason | Group | Why |
|---|---|---|
| `not_digital` | Clear | Every check passed. It waits only because scans always wait. |
| `no_possible_range` | Clear (digital) | Our list has no possible limits for this test, or the result is in words. Nothing is wrong with the row. |
| `unitless` | Clear (digital) | The test has no unit, so we can't check the name against one. The printed text is exact. Rules 2 and 3 apply. |
| `unverified_label` | Clear (digital) | The printed name is exact. Our list has no source for it ("Good Cholesterol", "TLC", "Polymorphs"). The row must show the printed name and ours. |
| `on_strict_limit` | Clear (digital) | All is read. The value stands exactly on a limit such as "< 200", and only the side is open, which the app does not judge. |
| `range_in_words` | Clear (digital) | The limit was printed in words ("up to 40"). The row shows those words. |
| `range_with_unit` | Clear (digital) | The range ends in its unit ("13 - 17 g/dL"). The row shows it as printed. |
| `name_unknown` | Stays in "New tests", own tick | The number may be clear, but a tick makes a new test, and the line may be no test at all. |
| `unverified_entry` | Doubtful: name | For T3 and urine protein our rule chooses between two tests (total or free T3, albumin or protein). |
| `unverified_unit` | Doubtful: unit | TSH in "mIU/mL" is most likely a misprint for a unit 1,000 times smaller. For uric acid and free T3 the converted number is ours, not the paper's. |
| `lookalike` | Doubtful: name | The name is easy to mix up with another (LDL and HDL, BUN and urea). |
| `fuzzy` | Doubtful: name | The app guessed the name from a similar spelling. |
| `ambiguous_label` | Doubtful: name | The printed name can mean two tests. |
| `match_review` | Doubtful: name | Our list chose the test by heading or unit, and asks for a look. |
| `review_context` | Doubtful: name | The test depends on its heading or sample, and that rule asks for a look. |
| `timing` | Doubtful: name | The paper prints another time than 2 hours after food. The app would file it under the 2-hour test. |
| `urea_no_range` | Doubtful: name | Without an upper limit, urea and BUN can't be told apart, and in mg/dL they differ about 2.14 times. |
| `unit` | Doubtful: unit | The unit is missing, or it is not one we know for this test. It may be another test. |
| `unit_plausibility` | Doubtful: number and unit | The number does not fit the unit. |
| `outside_possible_range` | Doubtful: number and unit | The value, or the printed range, is not possible in blood in this unit. It may be a lost point, another unit or another sample. |
| `value_unreadable` | Doubtful: number | No number could be read. Only the form can answer it. |
| `inequality`, `qualifier` | Doubtful: sign | "<0.5" is a bound. Without its sign it becomes a wrong measurement. |
| `range_reversed` | Doubtful: range | The low limit is above the high one. One is misread or misprinted. |
| `range_scale` | Doubtful: range | The value and the range seem to be in different units. |
| `range_second_line` | Doubtful: range | The range goes on below and is not whole. The line below may also hold part of the name. |
| `heading_unknown` | Clear (digital) | The only doubt is a heading above the row that our list does not have. The printed heading must stand above the group. The reader gives this code only when nothing else about the row is doubtful. |
| `row_context` | Doubtful: heading | Old or control results, another person or sample, or half a name. |
| `page_not_certain` | Doubtful: all, until split | It mixes two things, see below. |
| `low_confidence` | Doubtful: all, until split | It mixes two things, see below. |
| `two_people` | Doubtful: all | The row may be another person's. |
| `two_dates` | Doubtful: all | The row may be of another day. |
| `other_sample` | Doubtful: all | The row may be of urine or another fluid, not blood. |
| `two_values` | Doubtful: all | The same test stands twice with different numbers. |

## Two reasons to split later

They need a new code from the reader, so they stay doubtful now. (`row_context` is split since STORY-124.)

- **`page_not_certain`**: the rows may be read well, and the doubt is whose page it is and of which day. One question for the page ("Is this page for Asha, 3 March?") answers it, and 30 ticks don't. After "yes" its rows can be clear. A page with a comparison or old results stays doubtful. This touches the rules of STORY-108, so the security reviewer should agree.
- **`low_confidence`**: on a digital page most often no range is printed, and that alone is clear. But it also covers a misspelt name and a printed H or L that disagrees with the numbers, which are true doubts.

## What it costs

On a digital check-up of about 120 rows, a good third of them wait today and none of these is clear. With this table about two thirds of the waiting rows become clear; the others keep their own tick or stay in "New tests".

On the synthetic digital reports in `fixtures/reports` 54 of 164 rows wait, and only one becomes clear (`on_strict_limit`). Most of the rest are `row_context` (21), `range_scale` (14) and `low_confidence` (12), because those reports were made to be hard. All rows of a scan stay as they are today.
