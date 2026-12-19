# STORY-074: High / low / in range shown by icon, colour and words

- **Role:** a parent with colour-blindness; a screen-reader user; a doctor glancing.
- **Goal:** every flagged value says its status three ways: icon, colour and a word.
- **Reason:** REQ-028; colour alone fails many users and WCAG 1.4.1.
- **Linked:** REQ-028, REQ-015, REQ-016 (screens owned by the other analyst use this component)
- **Size:** one PR (`RangeStatus` component in `packages/ui`, used on mobile and web).

## Acceptance criteria
1. **Given** status high, low, in range, or no range printed, **then** the component renders a distinct icon, a token colour, and the words "High", "Low", "In range", "No range on report" from the string catalogue. *(unit: `packages/ui/test/STORY-074.range-status.test.tsx`)*
2. **Given** the component with colours removed (greyscale render), **then** the four states are still distinguishable by icon shape and word. *(unit: same file - asserts different icon names and text per state)*
3. **Given** a screen reader, **then** the accessible label is "<marker> <value> <unit>, <status word>, report range <low> to <high>". *(unit: same file)*
4. **Given** each status colour against its background token, **then** contrast is at least 3:1 for the icon and 4.5:1 for the word. *(unit: same file, computed from tokens)*
5. **Given** the status comes from the report's own flag or printed range, **then** the component never adds advice or interpretation words (no "dangerous", "normal for your age"). *(unit: same file - text is one of the four catalogue strings only)*

## Edge cases
- Empty: no range printed: "No range on report", never a guessed range.
- Error: unknown status value renders "No range on report" and logs a code (no value) per STORY-096.
- Offline: not applicable.
- Permissions: not applicable.
- Older user (Calm Mode): component scales with font size up to 200%.
- Doctor: same component in Doctor Mode.

## Out of scope
- Deciding high/low from population ranges (PRD principle: no interpretation).
