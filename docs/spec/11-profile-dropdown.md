---
file: 11-profile-dropdown.md
purpose: Full specification of the account dropdown opened from the profile pill.
depends_on: [00, 03, 04, 05, 06, 07, 10, 13, 16]
last_updated: 2026-12-29
---

# 11. Profile Dropdown

## 1. Objective
A Gmail-style account panel that drops below the profile control: current profile with an avatar-change action, a scroll box of all signed-in accounts (exactly two full rows visible), a text-only theme control, a Profile button, and Log out beside Add account.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| DD-01 | Same proportions as the Gmail account panel the owner showed | yes | [LOCKED] |
| DD-02 | Order top to bottom | profile block, accounts scroll box, theme, Profile, Log out + Add account | [LOCKED] |
| DD-03 | Avatar has a small edit badge that opens the system file explorer | yes | [LOCKED] |
| DD-04 | Shows username and the email of the current account | yes | [LOCKED] |
| DD-05 | Accounts list shows exactly two full rows at rest; more accounts scroll; never half a row | yes | [LOCKED] |
| DD-06 | Scrollbar invisible at rest, appears when the pointer is over the list; scrolling is "perfect" (snaps to whole rows) | yes | [LOCKED] |
| DD-07 | Theme control is text only, no icon | yes | [LOCKED] |
| DD-08 | Profile button is inactive for now (linked later when Settings is designed) | yes | [LOCKED] |
| DD-09 | "Log out" and "Add account" side by side in the last row | yes | [LOCKED] |
| DD-10 | Radius 12px | yes | [LOCKED] |
| DD-11 | Width 360px | yes | [PROPOSED] |
| DD-12 | No close X (Gmail's panel has one; the owner did not ask for it) | none | [OPEN] default: none; closes on Escape, outside click, focus leaving |
| DD-13 | The list includes the current account, marked with a Check icon | yes | [OPEN] confirm whether the current account is repeated in the list |
| DD-14 | Theme control form | label "Theme" at left, text segmented control "Light" and "Dark" at right | [OPEN] alternative: a switch with no icons |
| DD-15 | Inactive Profile button look | `aria-disabled="true"`, 50% opacity, no click action | [OPEN] |
| DD-16 | Open and close motion | 160ms / 120ms, opacity plus 4px translate plus scale 0.98, origin top right | [PROPOSED] |
| DD-17 | Long username in the dropdown | one line, ellipsis, full name in `title` | [OPEN] (pill uses a marquee; dropdown default is ellipsis) |

## 3. Anatomy and dimensions
Container: width 360px; max-height `calc(100vh - 80px)`; background `--bg-raised`; border 1px `--border-subtle`; radius 12px; shadow `--shadow-panel`; z-index 1000; `overflow: hidden`.
Position: fixed to the top bar's bottom edge plus 8px; right edge aligned to the avatar's right edge. If the window is narrower than 376px, align to the window with 8px margin.

| Block | Height | Content |
|---|---|---|
| A. Profile block | 88px | Padding 16px. Left: avatar 56px circle; edit badge bottom-right: 24px circle (pill allowed, it is a badge), `--bg-base` fill, 2px ring in `--bg-raised`, PencilSimple 16px. Right of the avatar 16px gap: username 15px/24px 600 `--text-primary`; email 13px/20px 400 `--text-secondary` (both single line). |
| Divider | 1px | `--border-subtle` |
| B. Accounts scroll box | 112px for two rows (56px per row), or 56px if only one account | See section 4. |
| Divider | 1px | |
| C1. Theme row | 40px | Padding 0 16px; label "Theme" 13px/20px 500 `--text-primary`; control right-aligned. |
| C2. Profile row | 40px | Full-width text button, 13px/20px 500, left-aligned, padding 0 16px. Inactive per DD-08 and DD-15. |
| Divider | 1px | |
| C3. Action row | 56px | Padding 12px 16px; two equal-width buttons, 8px gap, height 32px, radius 6px, 1px `--border-subtle`, 13px/20px 500 centered: "Log out" and "Add account". |
Approximate total with two accounts: 88 + 1 + 112 + 1 + 40 + 40 + 1 + 56 = 339px. Measure and report the real value.

## 4. Accounts scroll box (DD-05, DD-06)
- Row: height 56px (including a 1px bottom divider inside the 56), padding 0 16px, grid `32px 1fr 20px`, column gap 12px. Avatar 32px circle. Name 13px/20px 500; email 12px/16px `--text-muted`. Right slot 20px: Check icon (16px) for the current account (DD-13).
- Row states: hover `--bg-hover`; pressed `--bg-pressed`; focus-visible ring inside the row (inset).
- The viewport height is exactly 2 x 56 = 112px. With 3 or more accounts the box scrolls vertically.
```css
.account-list { height: 112px; overflow-y: auto; overscroll-behavior: contain;
  scroll-snap-type: y mandatory; scrollbar-width: thin; scrollbar-color: transparent transparent; }
.account-list:hover, .account-list:focus-within { scrollbar-color: var(--border-strong) transparent; }
.account-row { height: 56px; scroll-snap-align: start; }
```
- If you need a fade-in for the thumb, use the `::-webkit-scrollbar` pieces: width 8px (always reserved so layout never shifts), thumb transparent at rest, `--border-strong` on `:hover` with a 150ms transition, radius 4px.
- The list must stop cleanly at both ends (no rubber-band, no half row: verify the scroll offset is always a multiple of 56px after scrolling settles).
- With one account the box is 56px tall and does not scroll; with zero accounts it is not rendered (the user is signed out).
- Keyboard: Tab moves through rows; ArrowUp and ArrowDown also move focus between rows; the focused row scrolls into view and snaps.
- Row click switches account (16).

## 5. Theme control (DD-14)
Default: label "Theme" and a two-option segmented control, options "Light" and "Dark" as plain words (13px/20px 500), height 28px, radius 6px, container `--bg-raised-2`, selected option `--bg-base` with 1px `--border-subtle`. Implemented as `role="radiogroup"` with two `role="radio"` buttons. Choosing an option applies the theme immediately (12). No icons anywhere in this control.

## 6. Behavior
- Open and close per 10. On open, focus moves to the dropdown container (`tabindex="-1"`, `role="dialog"`, `aria-label="Account"`, not modal). Tab order follows visual order. Escape closes and returns focus to the profile button.
- Closes on: Escape, a pointer press outside, focus moving outside, or choosing Log out.
- Opening the dropdown closes the notification panel and the reverse.
- Edit avatar: clicking the badge calls the avatar flow in 16 (system file picker via the main process). The avatar updates in A, the list row of the current account, and the pill.
- Add account: starts the add-account flow in 16 (closes the dropdown, no confirmation).
- Log out: signs out the current account only (16); default has no confirmation dialog [OPEN in 16].
- Profile: no action (DD-08).

## 7. Reference URLs
- WAI-ARIA disclosure pattern: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/
- WAI-ARIA radio group pattern: https://www.w3.org/WAI/ARIA/apg/patterns/radio/
- CSS scroll snap: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll_snap
- scrollbar-color: https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-color
- overscroll-behavior: https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior

## 8. Acceptance criteria (measure and quote)
- Width 360px; radius 12px; top gap from the bar 8px; right edge aligned with the avatar's right edge (0px difference).
- Accounts viewport exactly 112px with 3, 4, and 10 accounts; after every scroll settles `scrollTop % 56 === 0`.
- Scrollbar thumb is transparent when the pointer is outside the list and visible when inside; the list's content width does not change when it appears.
- Exactly two full rows visible at rest with 2 or more accounts; no partial row at any scroll position after settling.
- Theme control has no icon; label and options are 13px/20px.
- Log out and Add account are equal width (difference 0px) and 32px tall.
- Escape and outside click close; focus returns to the profile button.
- Profile button does nothing and is exposed as disabled to assistive technology.
- Light and dark pass 13 contrast checks; 0 console errors.

## 9. Boundaries
Always: fixed row height 56px; snap scrolling; tokens; text-only theme control.
Ask first: adding the X button, a footer link, an account count label, or a third action.
Never: icons in the theme control; half-visible rows; a visible permanent scrollbar; placing Add account anywhere except beside Log out; wiring the Profile button.

## 10. Out of scope
The Settings page; account switching internals (16).
