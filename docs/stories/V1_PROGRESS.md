# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last check: **24 Dec 2026, about 02:20 UTC**, `main` with PR #170 (3a6d83ec).
The full check was at c67b2425; since then only the cells of the merged PRs were checked.
v1 is what OD-026 says, plus OD-036 to OD-039. The states come from reading code, tests and CI results; nobody ran the app for this count.

## Counting rule
- **Unit:** one story on one platform is one cell. Every cell counts 1; no weights.
- **Rows:** every story whose Release column in `TRACEABILITY.md` says v1, wholly or partly. Only its v1 criteria count.
- **Cells:** the platforms that the story's planned tests name. A rule in shared code (`packages/core`, `ui`, `i18n`) counts for web and
  for Android. "Backend" is the database, functions, scheduled jobs and the release and deploy workflows. The install guide counts as Android.
- **An app must call it.** Code that no app calls is not merged for that app, however many of its own tests pass.
- **State:** the worst state among the cell's v1 criteria.
  - `N`: a criterion is not built, or not met in what ships.
  - `T`: the code is merged, but a test that the story requires is missing.
  - `P<n>`: everything missing is in open PR n, including the fix of a known fault.
  - `M`: merged, called by the app, with tests on `main`.
  - **Strict:** a fault in what ships makes the cell `N`, also when the code is merged and its tests pass (team lead, 24 Dec 2026).
- **Done %** is `M` divided by all cells of the platform. **Reachable %** is `M` plus `P`: what merging today's open PRs would give.
- New scope is a new row, so the total changes in view. No row is dropped without an owner decision; a split moves only what was decided.

**After a merge:** change that PR's `P<n>` cells to `M`, but only after checking that the app calls the code and that the story's tests
are on `main`. Then run the count, and update the table of counts and the date.

## State (`-` means no such cell)
```v1cells
#story web android backend
001 M M M
006 M M M
007 N N M
008 M M M
009 M M M
010 N N -
011 M M -
012 M M -
013 N N M
014 M M M
015 M M M
016 M M -
017 M M -
018 M M -
025 M M M
026 M M M
027 M M -
028 M M -
050 M M M
051 M M M
056 - - M
057 M M M
058 M M M
059 N N M
060 - - M
061 - - M
062 M M M
063 - - M
064 M M M
065 M M M
066 M M M
067 M N M
068 M M M
069 - M M
070 - - M
071 M M -
072 M M M
073 M M -
074 M M -
078 - M -
080 - M -
082 - - M
083 - - M
084 M M -
085 M M M
086 - - M
087 N N M
088 M M M
089 - M M
090 M M M
091 N N M
092 M M M
093 M M -
094 M M -
095 - M -
096 M M M
097 - - M
098 - - M
099 - - M
100 M M M
101 M M M
102 N N -
103 N N -
104 N N -
105 N N -
106 N N -
107 N N -
108 M M M
109 M M -
110 M M M
111 - N -
112 - - N
113 - - N
114 N N N
117 N N N
120 M M -
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 24 Dec 2026, about 02:20 UTC
**v1, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | Done before #170 (d9007ba1) | **Done with #170** | Test missing | Not built or not met |
| --- | --- | --- | --- | --- | --- |
| Web | 57 | 32, 56% | **43, 75%** | 0 | 14 |
| Android | 63 | 35, 56% | **47, 75%** | 0 | 16 |
| Backend | 50 | 43, 86% | **46, 92%** | 0 | 4 |
| All | 170 | 110, 65% | **136, 80%** | 0 | 34 |

**Since the count of 23 Dec** (`main` at 6905dba1: 104):
- **Before #170, 8 cells more:** 014 backend (#156), 057 web and Android (#164), 088 web and Android (#161), 098 backend (#158, #163), 120 web and Android (#166).
  **Two fewer:** 026 web and Android. A number printed with separators, such as "1,20,000", got no High or Low from the printed range. The fault is older than that count, which did not know it.
- **With #170, 26 cells more:** 108, 110 and 101 on all three; 012, 015, 016, 017 and 018 on web and Android, because the apps now read and save values; 084 Android;
  and 014, 026 and 028 on web and Android, because the fault with separators is fixed.
- **0 cells, also in #170:** STORY-028 AC8 (a v1.1 criterion, built early); only blank pages are removed (007, see below); the rules for values without a check (needed by 117).

**What the open work gives.** Read on the branches, nothing of it is merged. **90% is 153 cells.**
| Step | Web | Android | Backend | All |
| --- | --- | --- | --- | --- |
| Bundle 3 (`lead/bundle-3`): 113, 114, 059, 087 web, 010, 112 | 47, 82% | 50, 79% | 49, 98% | 146, 86% |
| Layout C (102 to 107) | 53, 93% | 56, 89% | 49, 98% | **158, 93%** |

After both, 12 cells stay open: 087 Android (one test, not started) and 11 that wait for the owner: 007 (2), 117 (3) with 013 (2), 091 (2), 067 (1), 111 (1).

- **Android flows** of 015, 084, 110 and 108 passed on an emulator in run 51480769286 on an earlier commit of #170, except one: "every value in a report links to its page" at 200% text
  (the picture started below the screen; the flow now scrolls to it). The check of the system log after the flow of 108 failed and was changed too. Look at the final run of #170 for both.
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted.
- The table for the scope before OD-036 and OD-037 is no longer kept; its last version came to `main` with #159.

## Why a cell is N
| Story | Cell | What is missing |
| --- | --- | --- |
| 007 page removal | web, Android | AC3, AC7: only pages that are provably blank are removed (#170). AC3 and REQ-004 also name graph and summary pages. Waits for the owner; then the story and the privacy text follow the answer |
| 010 same date, lab and values | web, Android | AC1, 2, 5: the comparison has no caller. Built, in bundle 3 |
| 013 confident or doubtful | web, Android | AC1 needs the server switch, STORY-117. The routing and the saving are there (#170) |
| 059 edit controls | web, Android | No screen lets a person edit a charted value. Comes with STORY-114, in bundle 3 |
| 067 join | Android | AC10: the App Link is built (#170) but off until the release settings exist, and needs a try on a phone; the scanner inside the app is on `feat/story-067-invite-scanner` and waits for the owner |
| 087 export | web, Android | AC10: the corrections in the download. Built, in bundle 3. For Android the test that the app passes them on (`apps/mobile/test/STORY-087.export-corrections.test.tsx`) is not written |
| 091 consent | web, Android | AC9: the texts for a managed adult and for a child still have places to fill in. Waits for the owner |
| 102 to 107 layout C | web, Android | Built on `feat/layout-c-2`, being merged with bundle 3 |
| 111 install guide | Android | AC7: three marked places wait for the app name, the web address and the pictures |
| 112 checks before a release | backend | AC7 (removal on request): built, in bundle 3. AC1 to AC6 are on `main` (#160) |
| 113 (v1 part), 114 correct and record | as in the table | Built, in bundle 3 |
| 117 auto-accept on | all | The switch is off, and the change that turns it on and its tests are not started. It waits for the owner (floor of 120 not reached), for STORY-114, and for every installed app to have the rules of #170 |

**Checked and not held against a cell:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
