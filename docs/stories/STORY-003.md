# STORY-003: Share a file to the app from WhatsApp, Gmail or Files

- Requirements: REQ-002
- Platforms: Android app
- Role: caregiver who receives a parent's report on WhatsApp
- Goal: tap Share in WhatsApp, Gmail or Files, choose the app, choose the person, and continue in the normal upload flow
- Reason: most recent reports arrive by WhatsApp or email; saving them should take seconds

## Acceptance criteria
"Done when" (PRD): **A PDF shared from WhatsApp lands in the upload flow for the chosen person.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given the app is installed and signed in, When a fixture PDF is shared with intent `ACTION_SEND` and MIME `application/pdf` from the WhatsApp package (or a test sender that sets the same intent and content URI), Then the app opens the upload flow with that PDF attached and asks "Who is this for?" | `e2e/mobile/STORY-003-share-target.yaml` |
| AC-2 | UI-mobile | Given the "Who is this for?" picker, When the user picks "Fixture Parent" and taps Continue, Then the upload flow shows the file on Fixture Parent's profile and saving creates the document there | `e2e/mobile/STORY-003-share-target.yaml` |
| AC-3 | UI-mobile | Given an image shared from Gmail and a PDF shared from Files, When each is received, Then each lands in the upload flow the same way | `e2e/mobile/STORY-003-share-target.yaml` |
| AC-4 | UI-mobile | Given several files shared at once (`ACTION_SEND_MULTIPLE`), When received, Then all appear in the upload flow for one chosen person, each as its own document by default | `e2e/mobile/STORY-003-share-target.yaml` |
| AC-5 | unit | Given an incoming share of an unsupported type, When the share handler validates it, Then it is refused with a plain message key (same accepted list as STORY-001) | `apps/mobile/test/STORY-003.share-handler.test.ts` |
| AC-6 | UI-mobile | Given the app is locked (app lock), When a file is shared to it, Then the user must unlock first and then lands in the upload flow with the file still attached | `e2e/mobile/STORY-003-share-target.yaml` |
| AC-7 | UI-mobile | Given the user is signed out, When a file is shared to the app, Then they see sign-in, and the file is not stored anywhere outside the app's private storage | `e2e/mobile/STORY-003-share-target.yaml` |

## Edge cases
- Empty: share contains no readable file - message, no flow started.
- Error: content URI can no longer be read (sender revoked it) - message "Please share again".
- Offline: the flow opens; saving follows STORY-001 offline rule.
- Permissions: the person picker lists only profiles the user may upload to (owner/caregiver: all; member: own profile only). A viewer who shares a file sees "You can view records but not add them".
- Older user in Calm Mode: picker shows large names with photos/initials; own profile first.
- Doctor: not applicable.

## Out of scope
Web Share Target on the web app; sharing out of the app; iOS share extension (REQ-209).
