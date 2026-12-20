# Design review: sign-in and invites (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only (nothing built yet).
Reviewed: `docs/design/mobile/sign-in-and-invites.md`, `docs/design/web/sign-in-and-invites.md`, against
`.claude/rules/ui.md`, `docs/design/NAVIGATION.md`, `docs/design/tokens.md`, STORY-065, 066, 067, 085, 086, 091.

## Verdict: CHANGES NEEDED (2 blocking, 6 non-blocking)

## Walkthrough: a 70-year-old joining for the first time (Android)
1. Her son sends a WhatsApp message with the APK link and an invite link. She installs the APK and taps "Open" in the installer, not the invite link.
2. SI-1 Welcome: she reads "you need an invitation" and taps "Continue with Google", because it is the only big button.
3. Google chooser, then SI-4 "This app is invite-only. Ask your family for an invite link." She already has one. Nothing on the screen tells her to go back to WhatsApp and tap it. **She is stuck (finding 2).**
4. If she does tap the invite link: SI-2 "You are invited", "Join". The spec then opens Google first and shows consent after the account exists. STORY-091 AC-2 and STORY-067 AC-1 require the opposite order (finding 1).
5. Consent, About you, look choice, lock, Home: those screens work for her (see the other reviews).

Web: the same order problem. The invite link opening `/join` in the browser works, and a signed-out visitor on any app URL is sent to SI-1.

## Findings

### Blocking
1. **Both platforms, SI-2 to CN-1 (the order for a new person).** The spec order is "SI-1 or SI-2, Google, CN-1 to CN-4" and "Join starts Google sign-in; on success the server accepts the invite and the app shows CN-1". STORY-091 AC-2 says consent comes "before Google sign-in and before any profile or account row exists". STORY-067 AC-1 says "no auth user ... until consent is given". ADR-003 is built as claim-then-sign-in. As drawn, the build would break a DPDP requirement and fail the acceptance tests. Required order: SI-2 "Join", then CN-1 to CN-4, then Google, then claim and redeem, then FS-1. The returning-member path (SI-1, Google, Home) stays as it is. Hurts: every new member, legally. It also breaks consent.md (see that review).
2. **Both platforms, SI-1 and SI-4 (invite holder dead end), plus the missing QR scanner entry (Android).** A person who opens the app from the launcher instead of the link reaches SI-4, which tells her to "Ask your family for an invite link" even though she has one. SI-1 and SI-4 must tell her what to do with the link she has, for example "Have an invite? Open the link in the message your family sent you." SI-2 also says it "opens from ... the in-app QR scanner" (STORY-067 AC-10), but no screen gives the scanner an entry point. Android needs a visible, labelled way into it from SI-1 and SI-4, or the AC must be changed. Hurts: the 70-year-old first-time user, who fails on her first try.

### Non-blocking
3. **Mobile, SI-1 (Calm scale).** One sentence says two things: Calm sizes "when the system font scale is 1.3 or more; otherwise standard", and also "the first screen is built to the Calm scale for everyone". I approve the second, which is what the web spec already says: SI-1, SI-2 and SI-5 use the Calm scale for everyone. Delete the first clause. Hurts: the developers (an ambiguous spec).
4. **Both platforms, SI-3 "already a member".** The copy reads "You're already in a family group". The glossary bans "group" in the UI, and STORY-067 AC-9 says "You're already in a family". Use "You're already in a family". Hurts: consistency, and the translators.
5. **Both platforms, SI-2 inviter name before sign-in (O1).** Both the recommendation (first name only) and the fallback sentence work. Under the consent-first order (finding 1), the same rule must apply to anything CN-2 shows before sign-in.
6. **Web, SI-8.** "Copied" changes for "the time the focus stays on it". Fine, because the live region carries the message. Confirm that the button's accessible name returns to "Copy link" so that a second press is announced again.
7. **Mobile, SI-8.** The QR `contentDescription` ("use Share to send the link instead") is good. The web alt text says "use Copy link instead". The wording differs only because the action differs, which is acceptable.
8. **Both platforms, SI-9 (O3).** There is no way to cancel an invite. That is acceptable for the MVP because invites expire after 7 days. Keep it as an open item.

## Consistency check (mobile vs web)
The screen IDs, titles, keys and order match. The web-only differences (Copy link, no scanner, "nothing is saved in this browser") are justified and keyed `w.signin.*`. The tokens are used the same way on both.

## Accessibility check (as specified)
Focus starts on the title. The buttons are at least 56 dp/px (Calm 64), the pinned button never covers text at 200%, errors are live regions with icon plus words, the QR has a text alternative, and there are no timers. These pass.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier findings 1 and 2 resolved; 2 new non-blocking)

- **Finding 1 (consent order): resolved.** Both specs now run: invite link or QR, then SI-2 (preview from the rate-limited `invite-preview`: family display name, inviter's first name, count), then CN-1 to CN-4, then Google, then join (redeem and consent records together), then FS-1. "Join" starts consent, not Google, and "Not now" stores nothing. This matches STORY-091 AC-2 and STORY-067 AC-1. The returning-member path is unchanged.
- **Finding 2 (dead end, QR entry): resolved.** Android: SI-1 has an outlined "I have an invite link or QR code" button, SI-4 gives a how-to plus the same button, and the new SI-10 "Use an invite" offers "Scan the QR code" (main) and "Paste the link". If the camera is denied, she can still paste. Web: SI-1 and SI-4 carry a "Have an invite?" block with a labelled paste field. Re-walk: the 70-year-old who opened the app from the launcher now sees the invite button on the first screen. Pass.
- **Finding 3 (Calm scale on SI-1): resolved.** The scale is now stated once: SI-1, SI-2, SI-5 and SI-10 use the Calm scale for everyone. (Superseded 20 Dec 2026: the owner chose option B, so these screens use the Standard scale; see `slice-2-build.md`, fourth pass.)
- **Finding 4 ("family group"): resolved.** The copy is now "You're already in a family".
- New, non-blocking:
  - N1. The web has no SI-10 screen (the paste block sits inside SI-1 and SI-4) while Android has one. That is acceptable because the content and words match ("Paste the link" on Android vs "Use this link" on the web). Align the button word, for example "Use this link" on both.
  - N2. `invite-preview` (O1) must be added to ADR-003 and covered by a security test (rate limit, no member names). This is a team-lead item, not a design gap.
- Findings 5 to 8 stand as non-blocking.
