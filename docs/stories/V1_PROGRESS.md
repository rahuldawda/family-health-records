# Progress towards v1

Owner: requirements-analyst. The daily report uses the numbers from this file. Last count: **24 Dec 2026, about 10:40 UTC**, `main` with PR #171 (6d06f16d) and the code of PR #174 (dbf0eb39).
The full check was at c67b2425; since then only the cells of the merged PRs were checked. On **25 Dec 2026** (`main` f2641491, with #174 to #178) no cell
changed; only the reasons below were rewritten after the owner's decisions OD-040 to OD-044. **Later on 25 Dec 2026:** 007 with #179 (merged), 091 with #180, 117 and 013
with #181. #181 is merged and its backend deploy passed (run 51770966224), so the table holds. #182 to #185 change no cell.
v1 is what OD-026 says, plus OD-036 to OD-044. The states come from reading code, tests and CI results; nobody ran the app for this count.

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
007 M M M
008 M M M
009 M M M
010 M M -
011 M M -
012 M M -
013 M M M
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
091 M M M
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
117 M M M
120 M M -
```

Count it, from the repo root:
```
awk '/^```v1cells/{f=1;next}/^```/{f=0} f&&!/^#/{n++;for(i=2;i<=4;i++)if($i!="-"){t[i]++;c[i,substr($i,1,1)]++}}
END{print n" stories";split("x web android backend",p," ");for(i=2;i<=4;i++)printf "%s cells=%d M=%d P=%d T=%d N=%d done=%.0f%% reachable=%.0f%%\n",p[i],t[i],c[i,"M"],c[i,"P"],c[i,"T"],c[i,"N"],100*c[i,"M"]/t[i],100*(c[i,"M"]+c[i,"P"])/t[i]}' docs/stories/V1_PROGRESS.md
```

## Counts on 24 Dec 2026, about 10:40 UTC
**v1, 76 stories:** with correcting and auto-accept (OD-036, OD-037), without deleting and the screen of changes (OD-039), with STORY-120.
| Platform | Cells | With #170 (ccc9f262) | With #171 (6d06f16d) | With #174 | With #179 | **With #180 and #181** | Test missing | Not built or not met |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Web | 57 | 43, 75% | 47, 82% | 53, 93% | 54, 95% | **57, 100%** | 0 | 0 |
| Android | 63 | 47, 75% | 51, 81% | 57, 90% | 58, 92% | **61, 97%** | 0 | 2 |
| Backend | 50 | 46, 92% | 49, 98% | 49, 98% | 49, 98% | **50, 100%** | 0 | 0 |
| All | 170 | 136, 80% | 147, 86% | 159, 94% | 161, 95% | **168, 99%** | 0 | 2 |

- **With #171, 11 cells more:** 114 on all three; 059, 010 and 087 on web and Android; 113 and 112 backend.
- **With #174, 12 cells more:** 102 to 107 on web and Android.
- **#175 to #178 move no cell.** The answers of 25 Dec 2026 move none either: a cell changes when the code is merged, not when the question is answered.
- **With #179, 2 cells more:** 007. **With #180, 2 more:** 091 (the owner approved the texts, OD-045; the release-only check for open places passes, the sign-off lines are for the release). **With #181, 5 more:** 117 on all three, 013 on web and Android.
- **Android flows** of 010, 087, 102, 107 and 114 have passed on an emulator (run 51574790312 on 150e51b6, the head of #174, all parts green).
- STORY-118 (v1.1 at the earliest) and STORY-119 wait for the owner and are not counted.

## Why a cell is N, and what makes it count (25 Dec 2026)
The first four rows are done with #179, #180 and #181. **The two cells left, 111 and 067, both need something from the owner first.**

| Story | Cells | Missing criterion | Must be merged | Must be done by hand | Then |
| --- | --- | --- | --- | --- | --- |
| 007 page removal | web, Android (2) | AC3, AC7 | OD-041 in REQ-004, the story, the app's words and the tests: only blank pages are removed, and nothing says "graph pages" | Nothing | 161 |
| 117 confident values | web, Android, backend (3) | AC1 to AC6: the switch is off | One PR with the migration that turns the switch on, the pgTAP file, the web and Android flows, the changed tests that expect "off", the floor of G28 (107 and 102, none wrong) with its output, and security's confirmation | After the merge: see that the backend deploy passed. No release is needed | 164 |
| 013 confident or doubtful | web, Android (2) | AC1: accepted without a person | Nothing of its own: the PR of 117 | Nothing | 166 |
| 091 consent | web, Android (2) | AC9: open places in the texts for a managed adult and for a child (the region of the file storage; the name and email of the contact) | New text versions without an open place. The contact itself is never in git (OD-044): the text says where the app shows it. The check with `FHR_RELEASE_GATES=1` passes | **Owner:** approves the texts before the merge, and confirms the storage region | 168 |
| 111 install guide | Android (1) | AC7: one marked place | The pictures in the guide (the web address is in, 1 Jan). The check with `FHR_RELEASE_GATES=1` passes | **Owner:** downloads and adds the pictures (docs/OWNER_RELEASE_SETUP.md, group 8). **Team:** the pictures of the finished app on an emulator, with invented names (the flow that takes them is merged with #182) | 169 |
| 067 join | Android (1) | AC10, v1 part: the App Link is built but off | The package id of OD-043, and a step in `deploy-web.yml` that publishes `/.well-known/assetlinks.json` | **Owner:** makes the Cloudflare project and the signing key, and sets `WEB_ORIGIN` and `ANDROID_APP_LINK_CERT_SHA256`. **Then:** the web app is deployed and `release.yml` makes the signed APK, which needs every release setting, the sign-offs of compliance and rows 091 and 111. On a real phone a link tapped in WhatsApp opens the invite screen | 170 |

"Then" is the total if the rows are finished in this order. 067 is last for a reason: the release run stops while 091 or 111 is not finished.
For the same reason the pictures cannot come from the APK of that run; they come from a build of the same code on an emulator.

**How the rule is read for these cells**
- 091 and 111 count when the text is merged and the release-only check passes on `main`. The sign-off lines of compliance, the two contact secrets and
  the publishing of the texts are needed for the release, not for the cell.
- 067 counts only after the try on a phone (team lead, 25 Dec 2026). The setting is part of what ships, and no automated test shows a tap in WhatsApp.
- 007: the privacy text must say the same as the app before the release. No criterion of STORY-007 names it, so it does not hold the cell.
- The scanner inside the app (OD-042, v1.1) no longer holds a cell. The share of v1 does not change by that: the App Link holds the same cell.

**Checked and not held against a cell:** shared functions that no app calls, where the app does the same job with other tested code (for example
the chart layout of STORY-026 and the emergency card of STORY-051); and STORY-099, whose storage routing runs in the backend.
**Known faults that no v1 criterion names,** so no cell is lost for them: see STATUS.md, "Known limits". The two about large text were fixed by #176.
**Not checked:** owner settings, provider accounts, and how anything behaves on a real phone.
