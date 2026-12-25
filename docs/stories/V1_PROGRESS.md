# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last check: **24 Dec 2026, about 10:40 UTC**, `main` with PR #171 (6d06f16d) and the code of PR #174 (dbf0eb39).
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
010 M M -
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
059 M M M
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
087 M M M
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
102 M M -
103 M M -
104 M M -
105 M M -
106 M M -
107 M M -
108 M M M
109 M M -
110 M M M
111 - N -
112 - - M
113 - - M
114 M M M
117 N N N
120 M M -
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 24 Dec 2026, about 10:40 UTC
**v1, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | With #170 (ccc9f262) | With #171 (6d06f16d) | **Done with #174** | Test missing | Not built or not met |
| --- | --- | --- | --- | --- | --- | --- |
| Web | 57 | 43, 75% | 47, 82% | **53, 93%** | 0 | 4 |
| Android | 63 | 47, 75% | 51, 81% | **57, 90%** | 0 | 6 |
| Backend | 50 | 46, 92% | 49, 98% | **49, 98%** | 0 | 1 |
| All | 170 | 136, 80% | 147, 86% | **159, 94%** | 0 | 11 |

- **With #171, 11 cells more:** 114 on all three; 059, 010 and 087 on web and Android; 113 and 112 backend.
- **With #174, 12 cells more:** 102 to 107 on web and Android.
- **All 11 cells that are left wait for an answer or a setting of the owner.** #176 (the follow-up to the layout) moves no cell.
- **Android flows** of 010, 087, 102, 107 and 114 have passed on an emulator (run 51574790312 on 150e51b6, the head of #174, all parts green).
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted.

## Why a cell is N
| Story | Cells | What is missing | Waits for |
| --- | --- | --- | --- |
| 007 page removal | web, Android (2) | Blank pages only (OD-041); AC3 is met. AC7: the words are changed and their protected tests wait for `amend-007-blank-words.mjs`; on Android the flow removes one blank page, AC7 asks two | qa (the amendment), a fixture with two blank pages |
| 117 auto-accept on | web, Android, backend (3) | The switch is off; the change that turns it on and its tests are not started | Owner: 107 (web) and 102 (Android) of 160 test values are accepted, none wrong; the agreed floor is 120. Then: every installed app has the rules of #170 |
| 013 confident or doubtful | web, Android (2) | AC1 needs the switch. The routing and the saving are there | The same answer (117) |
| 067 join | Android (1) | AC10: the App Link is built but off, and needs a try on a phone; the scanner inside the app is on `feat/story-067-invite-scanner` | Owner: the scanner. Release settings: package id, signing key, web address |
| 091 consent | web, Android (2) | AC9: the texts for a managed adult and for a child have places to fill in | Owner: those texts and the privacy contact |
| 111 install guide | Android (1) | AC7: three marked places | Owner: app name, web address. Then pictures of the real app |

**Checked and not held against a cell:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Known faults that no v1 criterion names,** so no cell is lost for them (STATUS.md, "Known limits"): large text on "Check this value" and the Undo message.
**One open reading:** STORY-028 AC1 asks for "the printed range" on Home. For a range that the app could not read, such as "< 150 / > 499", Home shows
"No range on report" and not the printed words. The design contract (S5-B8) allows it, so the two cells count; read strictly they do not, and the total is 157 (92%). Since #176 the printed words are shown there, so this reservation is gone.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
