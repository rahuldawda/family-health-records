# ADR-014: A test that is not in our list ("own test"), and checking a whole report

Status: DRAFT, 1 Jan 2027, built on `feat/own-test-backend` (STORY-125). Author: backend-engineer. The team lead decides; security and the qa-lead review the migration and the one amended test.
Source: the owner, 1 Jan 2027, after the first real report: "I have no option to add new parameter."

## Context
- The dictionary has 56 tests; a usual check-up prints 80 to 120. A row whose test is not in it waits for ever: `validateChange` refuses a test the dictionary does not know, and a value with no test is in no chart.
- `lab_values.marker_code` means "a code of our dictionary". Every reader treats null as "we do not know the test", and an unknown code as "shown as its code, which is never health text".

## Decision
The name a person types is stored in a **new nullable column, `lab_values.own_test_name`**, and `marker_code` stays null. Never both (a table check, and the guard clears the name when a dictionary test is set).

| | New column (chosen) | `marker_code = 'own:<name>'` (refused) |
| --- | --- | --- |
| Meaning | each column means one thing; maps to FHIR `code.text` beside `code.coding` | free health text in a field that code, comments and reviews treat as a harmless code |
| Installed Android apps | see a value with no test: not drawn, in no chart. Nothing wrong is shown | would draw it: `buildSeries` keeps the first unit seen and **drops the others without a word**, and the title is the raw string |
| Server auto-accept gate | "no marker" still holds the value | an invented code passes the gate's `no_marker` check |
| Cost | guard, history, log and erase functions must know the column; one pinned column list changes (amendment) | almost none in SQL; every unknown-code path in the clients needs a special case |

### The rules
1. **What is stored.** Name as printed (trimmed, NFC, 1 to 100 characters, no control or direction characters, not only invisible ones); value as typed; unit as typed (at most 50, may be empty); printed range as typed (at most 200), with the limits the report parser's own rule reads from it. `unit_normalised` is the typed unit and `value_normalised` the typed number: **no conversion, ever**. The server works the number out from the typed text itself, so the two cannot differ. A sign and a number, and a result in words ("Nil", "2+", "2-4"), are kept without a number, as for listed tests.
2. **One trend** is one person, the same spelling key of the name, and the same unit key. Name key: NFKC, lower case, micro sign to u, every run of other characters one space; letters of every script stay, and so do `%`, `#` and `+` ("NEUT%" and "NEUT#" are two tests). Unit key: `foldUnit`, except that `m` and `M` stay apart (milli, mega). Two units are two trends with the same name. A spelling that differs makes a second trend: that is the safe side, and `ownTestOptions` offers the names already used.
3. **Status** comes from the range and flag printed on that report only. No group, no card on Home; a High or Low is counted in Home's "not shown" sentence until a newer result of the same trend is judged.
4. **The dictionary learns the test later.** Nothing is re-labelled: the old values keep their own name and their own trend. `knownTestsNamed(name)` lets a screen offer the dictionary test when the typed name is one of its names; changing a saved value to it is a correction with a reason.
5. **The key of an own trend** in `Series.markerCode` is `own:<id of its earliest value>`, never the name: that field goes into element ids, map keys and could reach an address. `seriesName(series)` gives the words, `findSeries(series, key)` finds the trend by the id of any of its values, so a screen that is open survives an older report being added.

### Writing
One function, `public.save_own_test`, for both a waiting value (becomes `confirmed`, no reason) and one that is in the charts (a reason and the version are needed, as in `correct_reading`). `authenticated` gets **no** new UPDATE grant: the six granted columns are pinned by three tests, and the range would otherwise become writable by PATCH. Same guard, same rights, same 600 an hour limit, same activity entries. Refusals are fixed words, also `invalid_name`, `invalid_unit`, `invalid_range`.
A signed-in client cannot insert an own name (it is cleared): the app's reading never invents one.

### Reading
`chart_values` is not changed: its columns are a pinned whitelist, and changing a result type means dropping the function. `public.own_test_names(p_profile)` gives id and name, with the same rights and consent rule; the client asks it only when `chart_values` returned a value with no marker. If that read fails the whole read fails ("Try again"), so own tests never vanish silently; a server that does not have the function yet (404) means there are none.

### Every reader of `marker_code`, checked 1 Jan 2027
| Reader | Own test |
| --- | --- |
| `chart_values`, `trends_counts` | returned and counted with a null marker, as an unmatched value is today; counts stay right |
| `app.lab_values_review_guard`, `_history`, `_review_effects` | know the name and the range as content: checked, logged, recorded in `before` and `after` |
| `correct_reading` | setting a dictionary test clears the own name; a null marker keeps it |
| `app.erase_values` (removal on request) | clears the name too; the history entries are erased as before |
| auto-accept gate, `recall_auto_accepted` | never apply: an own test is always confirmed by a person |
| purge of a report, of a person, of an account | the row's rules, unchanged: a confirmed value outlives its report; the name goes with the row |
| export | `select=*` has it in `lab_values.json`; `corrections.json` names the test |
| series, trend model, display unit, summary, report list, report counts | handled (STORY-125) |
| `validateChange`, `allowedUnits`, `checkCorrection`, `testOptions` | dictionary tests only, unchanged; own tests have `validateOwnTest` |
| duplicate check, search of stored text | do not read `marker_code` |

### States and history
`pending` to `confirmed` only through a person. `rejected` ("Not a test result") is as today and carries no own name. Nothing goes back to `pending`. A history entry has the keys `own_test_name`, `ref_range_text`, `ref_low`, `ref_high` only when one of them is involved, so the entries of other changes keep their shape.

### Privacy
The name is health data like the value: in the body of a POST, never in an address, log, activity entry or error. Errors are fixed words and quote nothing. RLS is the row's.

### Installed Android apps (and an open web page)
They do not ask for the column. An own test is a confirmed value without a test: not in Trends, listed in a report under the text of its row, counted as not drawn. If such an app corrects it to a dictionary test, the server clears the own name. Nothing is lost or mislabelled.

### Safe on the hosted database
One nullable column with no default (catalogue only), one check added `not valid` and then validated, two triggers and five functions replaced, four functions added. No rewrite, no backfill, no index. `lock_timeout` 5 s: if the table is busy the migration fails cleanly and is run again. **Order: the migration must be live before the web app that asks for the column** (the review's read would answer 400).

## Part 2: why a value waits
Three nullable columns on `lab_values`, written once by the app's own reading (the insert of the upload) and never changed: no UPDATE grant, and a person's answer leaves them as they are.
| Column | What | Limit |
| --- | --- | --- |
| `printed_name` | the test's name as read. Health data | 200 characters; a longer one is left out whole, never cut |
| `printed_heading` | the heading the row stands under. Health data | the same |
| `wait_reason` | one code of `extraction/wait-reason.ts`; null when the app took the value itself | `^[a-z][a-z_]{1,39}$` |

- **One code, not a list.** A row can have several reasons. What is wrong with the row itself comes before what only the whole file shows, because that is what a person can check.
- **The codes** are the reader's `review_reason` and `hold`, and: `name_unknown`; `two_people`, `two_dates`, `other_sample`, `page_not_certain`, `two_values` (the file); `not_digital` (a scan with nothing against the row); `low_confidence`.
- **The server checks the shape of a code and not the list.** A closed list would make every upload of a newer app fail until the next migration.
- **`doubtOf(value)`** turns the code into what to check. No code (every value from before, and every upload of an installed app), and a code this build does not know, mean "check every part". Only `not_digital` counts as read clearly. What this costs: in a digital report no waiting row is "read clearly", because such a row is taken without a person; in a scan it is every row with nothing against it. The clinical reviewer confirms the list.
- A value the server itself put back to waiting has no code, so it is doubtful.
- A removal on request clears name and heading. They are in no history entry and no activity entry.

## Part 3: many answers in one call
`public.answer_readings(p_document_id, p_answers jsonb) returns jsonb`: answers for values of **one** report, `same`, `change`, `own` or `not_result`, each with the version the person saw; back comes one line per answer, in the same order: `{id, ok: true, version}` or `{id, ok: false, code}`.

**What happens when half of it fails.** The half that is fine is saved. Every row is undone alone (a subtransaction) and says why. All-or-nothing was refused: one row that somebody else answered a minute ago would throw away the other 92, and the person cannot know which one it was. The screen says "Saved 8. 2 were not saved. They are still ticked."
**What happens when the answer is lost.** The same call can be sent again: a row this person saved with the same content says ok and is not saved twice. Another person's save, or another content, is `changed_meanwhile`.

| Rule | How |
| --- | --- |
| Who | `app.can_write_profile` for the report's person, once for the call and again by the guard for every row. An id of another report is `not_allowed`, in that row only |
| Report | stored (`ready`) and not in Trash, held for the call, so it cannot go to Trash between two rows |
| Each row | the single save: the same UPDATE and `save_own_test`, so the same guard, history entry, activity entries and version |
| A reason | the call carries none, so a value that is in the charts is not changed by it: `reason_required`. `same` may confirm a value the app took by itself, as today |
| Order | the rows are locked in order of id first: two people saving the same report wait for each other and never block each other |
| Errors | a word of a closed list; anything else is `failed`. Nothing that was sent is quoted |

**The limits, and why.**
- **100 answers in a call.** The longest report seen has 93 rows, so a report is normally one call. On a busy test machine (load over 20) 100 rows took 1.3 s; the server stops a call at 8 s, and the test fails above 4 s. The client splits longer lists.
- **200 kB for a call**, far above 100 full rows of text (with the longest name, value, unit and range that are about 70 kB in Latin letters, and about 150 kB in an Indian script).
- **600 edits an hour and person, as today**: every saved row counts as one, in the same counter as single saves. A batch gives no way around the limit. A refused row does not count. When it is used up, the rows that were saved stay saved and the rest say `rate_limited`. Six reports of 93 rows fit in an hour; the seventh waits.

The screen's side is `rowsOfReport`, `answerOf`, `answersOf`, `ReviewApi.answerMany` and `tally` (`review/answer-many.ts`, `review/api.ts`). Nothing in it ticks a row: whether one button may tick several clearly read rows is the owner's decision and changes nothing here.

## Part 4: a value the app missed, typed in by hand
`public.add_reading(p_value_id, p_document_id, p_page_no, p_marker_code, p_own_test_name, p_value_original, p_unit_original, p_value_normalised, p_unit_normalised, p_ref_range_text, p_ref_low, p_ref_high) returns integer`.

| Rule | How |
| --- | --- |
| Who | who may correct a value of that person today (`app.can_write_profile`) |
| Report | stored and not in Trash. The insert policy is not opened: an app can still insert only its own reading, only while the upload is open |
| What is stored | `origin = 'manual'`, `confirmed`, by whom and when, the day of the report, the page it stands on; no raw text, no box, no score, no reason for waiting. A listed test, or an own test of which the server works the number out itself; never both |
| "Typed by hand" | follows from `origin`, which nothing changes, also not a correction: `ListedValue.typed`, and `ReviewApi.typedIds` for Trends (`chart_values` has no origin, and its columns are pinned) |
| The page | required (`lab_values_source_required`): the page the person has in front of them |
| Sent twice | the id is made once by the app and travels with the call. The same call again says ok and adds nothing; another content or person is `changed_meanwhile`, an id of another report `not_allowed` |
| History | one entry, action `add_reading`, with what was typed. `before` is an empty object, because null there means "removed on request" in every installed app |
| Activity, limit | one `edit` entry, and one of the 600 edits an hour |
| The same test twice on a report | allowed: some papers print it twice. The app asks first (`alreadyOnReport`) |
| Wrong test or number | corrected like any other value, with a reason. A typed value cannot be taken out again: nor can any other confirmed value in v1 (`delete_reading` is v1.1) |

An installed app shows such a value as a checked one, without the words "Typed by hand", and its download calls the entry "Value corrected".

## Order of the release
Three more migrations after part 1, each additive, each with `lock_timeout` 5 s, no rewrite and no backfill. **All four must be live before the apps that use them**: the new web app asks for the new columns when it reads values, and sends three of them with an upload. The other way round is safe: an installed app works with the new database.

## Consequences and open points
- The same name and unit for blood and urine is one trend unless the person types the sample into the name. The screen should say "as printed, with the sample if the report prints one" (design).
- A result in words for a test not in the list can be kept (it is listed with its report), but Trends shows no words today.
- A value typed by mistake stays until v1.1 brings removal. The form should show the value once more before "Save value" (design).
- Two trends of one test, by spelling, can be joined only by correcting a value's name, one by one.
