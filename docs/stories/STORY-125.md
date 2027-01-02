# STORY-125: Keep a test that is not in our list

- **Role:** someone who uploaded a report that prints a test the app does not know.
- **Goal:** keep its value under the name on the paper, and see it in Trends from report to report.
- **Reason:** the owner, 1 Jan 2027, after the first real report: "I have no option to add new parameter."
- **Linked:** ADR-014 (the design and every reader of a test's code); STORY-014 (Values to check), STORY-114 and 113 (correcting, with a reason), STORY-026 (Trends), STORY-087 (download).
- **Size:** server and shared logic first (this branch), then the web and the Android screens, which another developer builds.

## Acceptance criteria
Tests: database = `backend/supabase/tests/STORY-125_own_test.test.sql` (pgTAP); core = `packages/core/test/STORY-125.own-test.test.ts` (unit), unless a group names others. The screens' tests come with the screens.
1. **Save it. Given** a waiting value whose test is not in the list, **when** a person types the name on the paper, the value, the unit and the printed range and saves, **then** it is stored as typed and as checked by that person. Unit and range may be empty. *(database; core)*
2. **See it. Given** saved values of one person with the same name and the same unit, **then** they are one trend, named as the newest report prints it. Capitals, spaces and signs in the name make no difference; % and # do. *(core)*
3. **Never joined. Given** the same name in another unit, **then** it is a second trend, and no value is left out. An own test and a test of the list never join, whatever they are called. *(core)*
4. **Nothing is worked out. Given** an own test, **then** the value, unit and range are shown as printed: no conversion, and High or Low only from the range or the mark printed on that report. *(core)*
5. **Who may. Given** each role, **then** the owner and a caregiver can save for anyone and a member for themselves; a member for someone else, a viewer and another family are refused, and nothing changes. *(database: every cell, a waiting and a charted value)*
6. **In the charts already. Given** a value that is in the charts, **when** it is changed to an own test, or an own test is changed, **then** a reason is needed, a change by someone else in the meantime is never overwritten, and the history keeps the old name, value and range. *(database; core)*
7. **Wrong fields. Given** no name, something that is not a result, or a range the wrong way round, **then** nothing is sent and the field is named. The server refuses the same with a fixed word and quotes nothing. *(database; core)*
8. **Words. Given** a printed result in words ("Nil"), **then** it can be kept too: it is listed with its report and is not promised to Trends. *(database; core)*
9. **The list learns it later. Given** the app's list gets the test in an update, **then** saved values keep their own name and trend. A person can move a value to the listed test, with a reason. *(database; core)*
10. **For this person only. Given** a name typed for one person, **then** it is offered again for that person and never for another: a name can itself say something private. *(core: the caller passes one person's values)*
11. **No traces. Given** an own test, **then** its name is in no address, log, activity entry or error. A removal on request empties it, in the value and in the history. *(database; core)*
12. **Older apps. Given** an installed app that does not know own tests, **then** it shows no wrong trend and no wrong name, and changing the value to a listed test there takes the own name away. *(database; core: a row without the name is in no trend)*

For the page that checks a whole report (ADR-014 part 2; tests: `STORY-125_why_a_value_waits.test.sql` and `STORY-125.why-a-value-waits.test.ts`):

13. **Say what to check. Given** a value the app read and did not take, **then** its printed name, the heading above it and one reason are kept with it, and the app can say what to check: name, sign, unit, number, range, heading, or every part. *(database; core)*
14. **Not known is doubtful. Given** a value from before, from an older app, or with a reason this app does not know, **then** it is never shown as clearly read. *(core)*
15. **Nothing is lost for it. Given** a name or heading that is too long, or an app that sends none, **then** the value is stored all the same. *(database; core)*

For saving many answers at once (ADR-014 part 3; tests: `STORY-125_answer_readings.test.sql` and `STORY-125.answer-many.test.ts`):

16. **One save for a report. Given** rows of one report that a person ticked, changed, kept under their own name or marked as not a test result, **when** they save, **then** each row is saved as a single save would be: same rights, history, activity and hourly limit. *(database: every role; core)*
17. **A part fails. Given** one of them was answered by someone else, or is not right, **then** the others are saved, and each row says whether it was. A save whose answer got lost can be sent again and saves nothing twice. *(database; core)*
18. **Only what was ticked. Given** a row that was not ticked, or a form that is not finished, **then** it is not sent. A row without a number cannot be ticked. *(core)*

For a value the app missed (ADR-014 part 4; tests: `STORY-125_add_reading.test.sql` and `STORY-125.typed-value.test.ts`):

19. **Type it in. Given** a stored report, **when** a person who may correct its values types a test, value, unit, range and page, **then** it is saved as checked by that person, with a history entry. Not in a report that is in Trash or still being stored. *(database: every role; core)*
20. **Always said. Given** such a value, **then** it is marked "Typed by hand" wherever it is listed, also after it was corrected. *(database; core)*
21. **Once. Given** the answer to the save got lost, **then** saving again adds nothing twice. A test that is already on the report is pointed out first, and can still be saved. *(database; core)*

For two samples with the same name (ADR-014 part 5; tests: `STORY-125_printed_sample.test.sql` and `STORY-125.sample.test.ts`):

22. **The sample is in the name. Given** a row the paper puts under another sample than blood, **when** it is offered as a new test, **then** the name suggested says so ("Calcium, urine"). *(core)*
23. **Never one trend. Given** the same name and unit in blood and in urine, **then** they are two trends, also when the person leaves the name as printed. *(database; core)*
24. **Not sure is not joined. Given** a row whose sample the paper does not make clear, **then** it joins no other value until the name says the sample, and the app can ask for it. *(database; core)*

For what is stored (security review of 1 Jan 2027; tests: `STORY-125_stored_content.test.sql` and `STORY-125.unseen.test.ts`):

25. **"Saved" means saved. Given** a save that is sent again with another number, unit, limit or page, **then** it is not called saved: the answer is that the value was changed in the meantime. *(database)*
26. **Nothing unseen, nothing empty. Given** a name with a character nobody sees, a result with nothing to read, or a test code that has not the form of one, **then** the server refuses it; the app takes such characters out of a name first. *(database; core)*
27. **The number is the one in the text. Given** an own test, **then** no call can store another number than its text says. *(database)*

For one reason out of several (ADR-014 part 2; tests: `STORY-125.most-doubtful.test.ts`):

28. **The serious reason wins. Given** several reasons for one value, **then** the most doubtful one is stored, and each value says how its page was read. *(core: every clear reason with every doubtful one)*

For a removal on request (compliance review of 1 Jan 2027; tests: `STORY-125_erased_value.test.sql`):

29. **Nothing hints at it. Given** a value that is erased, alone, with its report, or after its report was purged, **then** its own name, printed name, heading, reason and sample are gone with the value. *(database)*

A report of any length is one save for the person: the app splits it into calls and gives one sum (tested with 250 rows).

## Edge cases
- Empty: no unit is an answer. Two tests without a unit never share a chart.
- Offline, or the save fails: what was typed stays, "Try again".
- The names cannot be read: Trends says it could not load, never that a test is not there.
- The report is in Trash: a waiting value cannot be saved; one in the charts can be corrected (as STORY-114 AC11).
- A value read before this release has no sample: it counts as blood unless its name says another one, and the app asks.

## Out of scope
A card on Home for an own test; joining an own test with a listed one; renaming all values of one trend at once; offering a name to the whole family.
