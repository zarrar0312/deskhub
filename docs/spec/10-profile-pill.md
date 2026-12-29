---
file: 10-profile-pill.md
purpose: Specifies the avatar that expands into a username pill on hover, with reserved width and a looping marquee for long names.
depends_on: [00, 03, 04, 05, 07, 08, 13]
last_updated: 2026-12-29
---

# 10. Profile Pill

## 1. Objective
At rest the control is just the avatar. When the pointer or keyboard focus reaches it, it smoothly widens into a pill that shows the signed-in username, so the owner always knows which account is active. A long username scrolls in a continuous loop instead of being cut off. The pill never moves or overlaps its neighbors.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| P-01 | At rest: avatar only | yes | [LOCKED] |
| P-02 | Hover expands to a pill showing the full username | yes | [LOCKED] |
| P-03 | Long names scroll like a carousel, continuous loop, no ellipsis | yes | [LOCKED] |
| P-04 | The pill reserves its full width in the layout from the start; neighbors never move | yes | [LOCKED] |
| P-05 | Click opens the profile dropdown (11) | yes | [LOCKED] |
| P-06 | Avatar 32px overall (30px image plus 1px border) | yes | [PROPOSED] |
| P-07 | Pill grows to the left; the avatar stays anchored at the right | yes | [PROPOSED] |
| P-08 | Max pill width 220px | yes | [PROPOSED] |
| P-09 | Expand on keyboard focus too | yes | [PROPOSED] |
| P-10 | Hover intent: expand after 80ms, collapse after 150ms | yes | [PROPOSED] |
| P-11 | Marquee speed 40px/s; start 500ms after expansion ends; gap 32px between repeats | yes | [PROPOSED] |
| P-12 | Reduced motion: no marquee; show the start of the name with a 12px fade mask and the full name in the accessible name and `title` | yes | [PROPOSED] |
| P-13 | Avatar fallback: first letter on `--bg-raised-2`, no random colors | yes | [PROPOSED] |
| P-14 | Pill stays expanded while the dropdown is open | yes | [PROPOSED] |

## 3. Geometry
```
rest:      [ avatar 32 ]
expanded:  [ 12 | username text | 8 | avatar 30 ]   border 1px around, height 32, radius pill
```
- Height 32px, `box-sizing: border-box`, border 1px (transparent at rest, `--border-subtle` expanded), background transparent at rest, `--bg-raised-2` expanded.
- Expanded width W = 1 + 12 + textW + 8 + 30 + 1 = textW + 52, capped at 220px. Therefore the text viewport is at most 168px.
- Username: 13px/20px, 500, `--text-primary`, `white-space: nowrap`.
- Avatar image: circle, `object-fit: cover`, 30px inside the 1px border.

## 4. Reserved width (P-04)
1. Measure the username width `textW` once, off-screen, with the real font: render a hidden span with the same font styles, read `getBoundingClientRect().width`, after `document.fonts.ready`. Re-measure when the username changes.
2. Reserved slot width = `min(textW + 52, 220)` px. Set it as `--pill-reserved-w` on the slot at first paint (use the last known width from storage to avoid a jump on launch).
3. The slot is a fixed-width flex item. The pill is absolutely positioned inside it, anchored right: collapsed width 32px, expanded width = slot width. Expansion only fills space already reserved; the bell and refresh never move.
4. A visible empty gap of `slotWidth - 32px` exists at rest between Refresh and the avatar. This is intentional (owner: "it will reserve its place"). With the name "Mansoor" the gap is about 72px.
```css
.profile-slot { position: relative; flex: none; width: var(--pill-reserved-w); height: 32px; }
.profile-pill { position: absolute; right: 0; top: 0; height: 32px; width: 32px; overflow: hidden;
  border: 1px solid transparent; border-radius: var(--radius-pill);
  transition: width var(--dur-open) var(--ease-out), background-color var(--dur-hover) ease, border-color var(--dur-hover) ease; }
.profile-slot[data-expanded="true"] .profile-pill { width: var(--pill-reserved-w); background: var(--bg-raised-2); border-color: var(--border-subtle); }
```
The name text sits to the left of the avatar; it fades in (opacity 0 to 1, 120ms, delayed 80ms) as the width grows, so text is never squashed mid-transition.

## 5. Marquee (only when textW > 168px)
- Content: two copies of the name separated by a 32px gap, in a row; animate `transform: translateX(0)` to `translateX(-(textW + 32)px)` linear, infinite. Duration = `(textW + 32) / 40` seconds.
- Start the animation 500ms after expansion finishes; stop and reset to translateX(0) when collapsed.
- Edge mask: `mask-image: linear-gradient(to right, transparent 0, #000 12px, #000 calc(100% - 12px), transparent 100%)` on the text viewport.
- If the name fits, do not animate (no mask).
- Pause the animation while the dropdown is open? No: it keeps running. [PROPOSED]

## 6. Behavior and semantics
- The control is one `<button>` containing avatar and name: `aria-expanded` (dropdown open), `aria-controls` (dropdown id), `aria-label="Account: {username}"`. The dropdown is a non-modal dialog (11), so use the disclosure pattern, not the menu-button pattern.
- Hover: pointerenter starts an 80ms timer; pointerleave starts a 150ms collapse timer; re-entry cancels it. Focus-visible expands immediately; blur collapses unless the dropdown is open.
- Click or Enter or Space toggles the dropdown.
- The pill does not expand while a different floating surface (notification panel) is open.

## 7. Reference URLs
- WAI-ARIA disclosure pattern: https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/
- CSS mask-image: https://developer.mozilla.org/en-US/docs/Web/CSS/mask-image
- CSS animations: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_animations
- document.fonts.ready: https://developer.mozilla.org/en-US/docs/Web/API/FontFaceSet/ready

## 8. Acceptance criteria
- At rest, only the 32px avatar is visible; the slot width equals `min(textW + 52, 220)`.
- Expanding changes the x position of the bell and refresh by exactly 0px (assert bounding boxes before and after in Playwright).
- Expanded width is measured and equals the formula; height stays 32px.
- A 60-character name loops seamlessly with no visible jump at the seam, no ellipsis, edges faded; a 7-character name does not animate.
- With reduced motion on, nothing scrolls; the full name is still available to assistive technology.
- Works for names in Latin, accented Latin, CJK, and right-to-left scripts without clipping the avatar.

## 9. Boundaries
Always: measure width after fonts load; reserve space; stop animation on collapse.
Ask first: changing the grow direction; max width; showing the email in the pill.
Never: push or overlap neighbors; use `text-overflow: ellipsis` in the pill; use JavaScript timers to move the text per frame (use CSS animation).

## 10. Out of scope
The dropdown contents (11) and account logic (16).
