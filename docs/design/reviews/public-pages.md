# Design review: public web pages (privacy policy, delete your account, download my data)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only. Web only (Android links to these pages).
Reviewed: `docs/design/web/public-pages.md`, against CONSENT.md C8 and C9, STORE_CHECKLIST B2 and B5, STORY-087, 088 and 091,
DISCOVERY_SUMMARY D12, and the consent reviews.

## Verdict: APPROVE (0 blocking, 5 non-blocking)

## Walkthrough: a 70-year-old who uninstalled the app and wants her account deleted
1. Her son sends her the link `/delete-account`. The page opens with no sign-in. The h1 says "Delete your account", followed by plain sentences and four bullets about what goes and what stays.
2. "Want a copy first?" links to "Download my data".
3. "Continue with Google". The page changes in place: "Download my data first", "Keep my account" (the filled button), and "Delete" lower down.
4. "Delete", then the dialog "Delete your account? This cannot be undone." In Calm, a second plain check. Then "Request received ..." and "OK".
She can do this alone. The safe choice is always the filled button.

## Findings (all non-blocking)
1. **`/delete-account` timing and channel.** It uses the DISCOVERY_SUMMARY D12 timing (23 and 30 days) and a placeholder for the channel. Correct, and consistent with web CN-7. The mobile CN-7 must change to match (consent review, finding 2).
2. **"I cannot sign in".** It shows only the grievance contact and does not promise deletion by email until CONSENT.md section 5 decides. Approved; this correctly avoids presenting an open item as decided.
3. **Rule 2 (no Google script until "Continue with Google" is pressed).** Approved. The web sign-in spec says the script loads on SI-1 and SI-2; on public pages it loads only on the click. Both statements are consistent, but say it once in the web-wide rules so the developers do not miss it.
4. **The privacy policy contents list at 1280, marked "(you are here)" in words and bold.** Approved. The `details` "On this page" at 360 is closed by default, which is fine for a long policy.
5. **"Google identity with no account: 'We have no account for this Google sign-in. There is nothing to delete.'"** Approved. It reveals nothing beyond what the person proved.

## Consistency check
The copy reuses the `m.consent.*` keys where the words are the same and adds `w.public.*` keys for the rest. The footer links are the same on all three pages and in CN-5. The tokens, type scale and line length are the same as in the app. Pages work without JavaScript for reading.

## Accessibility check
Landmarks, h1 and h2 order, a skip link, underlined links with meaningful text and at least 4.5:1 contrast, `scroll-margin-top` for in-page links (2.4.11), 48 px footer targets, and reflow at 200%. Pass.
