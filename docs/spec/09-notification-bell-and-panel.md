---
file: 09-notification-bell-and-panel.md
purpose: Full specification of the notification bell, the unread dot, the centered panel, and the one-at-a-time carousel.
depends_on: [00, 03, 04, 05, 06, 07, 08, 13, 15]
last_updated: 2026-12-29
---

# 09. Notification Bell and Panel

## 1. Objective
A bell in the top bar opens a centered modal panel (about 40% of the window) that shows notifications one at a time in a carousel whose controls appear only on hover or focus. The bell shows a red dot when anything is unread.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| N-01 | Bell replaces the theme icon | yes | [LOCKED] |
| N-02 | Unread indicator | red dot only, no number | [LOCKED] |
| N-03 | Dot geometry | 6px circle, top right of the bell, 2px ring in the top bar background color | [LOCKED] (size and ring were proposed to and accepted by the owner) |
| N-04 | Panel opens centered over the window, not attached to the bell | yes | [LOCKED] |
| N-05 | Panel width | about 40% of the window | [LOCKED] |
| N-06 | Panel type | modal dialog, closes on X | [LOCKED] |
| N-07 | Carousel | one notification at a time; arrows and dots visible only on hover | [LOCKED] |
| N-08 | Corner radius | 12px | [LOCKED] |
| N-09 | Panel layout (header, card, footer) | sections 4 and 5 | [LOCKED] for text styles stated by the owner; dimensions [PROPOSED] |
| N-10 | Open/close motion | 200ms ease-out / 160ms ease-in, scale 0.96 | [LOCKED] |
| N-11 | Width clamp | `clamp(400px, 40vw, 640px)` | [PROPOSED] |
| N-12 | Close methods | X button, Escape, click on scrim | [PROPOSED] (X is [LOCKED]) |
| N-13 | Item becomes read | when it has been the visible slide for 1000ms; "Mark all as read" marks all | [PROPOSED] |
| N-14 | Count badge shows | number of unread items; hidden at 0; "99+" above 99 | [PROPOSED] |
| N-15 | Panel opens on | the first unread item, otherwise the newest | [PROPOSED] |
| N-16 | Carousel wrap-around | no; arrows disable at the ends | [PROPOSED] |
| N-17 | Autoplay | none | [PROPOSED] |

## 3. Bell button
- Box 32 x 32, radius 6px, icon 20px. States from 08 section 5.
- Icon rendering: 03 section 5 (white with soft gray tonal contrast on dark; near-black with the same tonal ratio on light). Weight per 06 I-03.
- Unread dot: absolutely positioned inside the button, 6 x 6 circle, `background: var(--danger)`, `box-shadow: 0 0 0 2px var(--bg-base)`, positioned so the dot's center is 6px from the top and 6px from the right edge of the 32px box (top: 3px; right: 3px for the 6px dot). Measure and report the actual offsets. The dot does not change the button's layout.
- Accessible name: "Notifications" and, when unread, "Notifications, N unread" (visible dot has `aria-hidden`).

## 4. Panel anatomy (top to bottom)
Container: `position: fixed; inset: 0` scrim (z 1100) containing the panel (z 1200) centered with grid centering.
Panel: width per N-11; `max-height: min(560px, 80vh)`; `min-height: 320px`; background `--bg-raised`; border 1px `--border-subtle`; radius 12px; shadow `--shadow-panel`; `overflow: hidden`.

| Region | Height | Content and style |
|---|---|---|
| Header | 64px | Padding 0 20px. Title "Notifications": 20px/28px, 600, `--text-primary`. After the title, 8px gap, count badge: height 20px, min-width 20px, padding 0 6px, radius pill, 12px/16px 500, background `--accent-subtle`, text `--accent-text`. Right: close button 32 x 32 with X icon 20px. Bottom border 1px `--border-subtle`. |
| Body | flexible | Padding 24px 20px. Contains the carousel viewport. |
| Footer | 56px | Top border 1px `--border-subtle`. Padding 0 20px. Left: "Last checked 14:02" 12px/16px `--text-muted` (see 15). Right: "Mark all as read" text button, 13px/20px 500, color `--accent-text`; disabled (muted) when nothing is unread. |

## 5. Notification card
- Background `--bg-raised`, border 1px `--border-subtle`, radius 12px, padding 16px.
- Layout: grid, columns `32px 1fr`, column gap 12px.
- Icon well: 32 x 32, radius 6px, background `--bg-raised-2`, icon 20px, color `--text-secondary`. Icon by type (06 section 4).
- Title: 15px/24px, 500, `--text-primary`.
- Body: 13px/20px, 400, `--text-secondary`, margin-top 4px. Show the full text; the body region scrolls if the panel max-height is reached.
- Timestamp: 12px/16px, `--text-muted`, tabular numbers, margin-top 12px. Relative text ("2h ago") with the absolute local date-time in the `title` attribute and `datetime` on a `<time>` element.
- Unread: a 6px accent circle (`--accent`) to the left of the timestamp, 6px gap, removed once read.
- No actions or links inside cards unless the notification has a `url` (15); then the title is a button that opens it via the validated external-link path in 14.

## 6. Carousel
- Viewport clips overflow. Track is a flex row; each slide is 100% wide; index state `i`.
- Arrows: 32 x 32 buttons, radius 6px, `--bg-raised`, 1px border, CaretLeft and CaretRight 20px. Vertically centered on the card, 8px inside the viewport edges. Hidden (opacity 0, `pointer-events: none`) until the carousel is hovered or contains focus (`:hover`, `:focus-within`); fade 120ms. Disabled at ends (opacity 0.4).
- Dots: row of 6px circles, 8px gap, centered 16px below the card; current = `--text-primary`, others = `--border-strong`; each dot is a 16 x 16 hit area button with `aria-label="Go to notification N"`. Same hover reveal as the arrows.
- Only one notification: no arrows or dots.
- Keyboard: when the carousel region has focus, ArrowLeft and ArrowRight move; Home and End jump to first and last.
- Semantics (WAI-ARIA carousel pattern): region with `aria-roledescription="carousel"` and `aria-label="Notifications"`; each slide `role="group"`, `aria-roledescription="slide"`, `aria-label="2 of 7"`. A visually hidden `aria-live="polite"` region announces the current slide only when changed by the user.
- Off-screen slides carry `inert`.

## 7. Behavior
Open: click, Enter, or Space on the bell. Closes the profile dropdown first if open.
Focus: on open, move focus to the panel container (`tabindex="-1"`, `role="dialog"`, `aria-modal="true"`, `aria-labelledby` = title id). Trap Tab inside. On close, return focus to the bell.
Close: X, Escape, or a click that both starts and ends on the scrim.
Scroll lock: the page behind does not scroll; use `inert` on the app root while open.
States: loading (first fetch, no cache): skeleton-free text "Checking for updates" 13px muted; empty: title "You're all caught up" 15px 500 and body "New updates will appear here." 13px muted, centered; error: never shown as an error; fall back to cache and update "Last checked".
Order: newest first. Keep at most 100 items (15).
Bell dot: visible when unread count > 0; recomputed after fetch, after reading, after "Mark all as read".

## 8. Reference URLs
- WAI-ARIA modal dialog pattern: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- WAI-ARIA carousel pattern: https://www.w3.org/WAI/ARIA/apg/patterns/carousel/
- `inert`: https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert
- Intl.RelativeTimeFormat: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/RelativeTimeFormat
- Electron shell.openExternal (security notes): https://www.electronjs.org/docs/latest/api/shell

## 9. Acceptance criteria (measure and quote each)
- Panel width at 1366px window: `clamp` yields 546px; at 1920px: 640px (max); at 900px: 400px (min).
- Panel is centered: left gap equals right gap, top gap equals bottom gap (0px difference).
- Radius 12px; header 64px; footer 56px; card padding 16px; icon well 32 x 32.
- Open transition 200ms and starts at scale 0.96; close 160ms.
- Arrows and dots are invisible until hover or focus-within, then reachable by keyboard.
- Dot offsets and size measured and reported (6px circle; ring 2px).
- Focus trap and focus return verified; Escape closes; clicking inside the panel does not close it.
- Zero, one, two, ten, and one hundred notifications render correctly; long titles and long bodies do not break layout.
- Light and dark theme both pass 13 contrast checks.

## 10. Boundaries
Always: measure, tokens, focus management, `inert`.
Ask first: any action inside a card; sound; badges with numbers on the bell; autoplay.
Never: attach the panel to the bell; render notification text as HTML; show errors for failed background checks; auto-open the panel.

## 11. Out of scope
Notification server and schema details (15); settings for notification preferences.
