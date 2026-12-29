---
file: 08-top-bar.md
purpose: Specifies the top bar right cluster layout, the refresh button, and Electron drag-region safety.
depends_on: [00, 03, 04, 05, 06, 07]
last_updated: 2026-12-29
---

# 08. Top Bar

## 1. Objective
The right side of the top bar holds exactly three controls in this order: Notification bell, Refresh, Profile. They are aligned, evenly spaced, and never move.

## 2. Context (current)
Existing right cluster: sun icon button (theme), refresh icon button, profile pill with "M" avatar and "Mansoor". The search bar sits to the left and is out of scope.

## 3. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| TB-01 | Remove the theme icon; bell takes its slot | yes | [LOCKED] |
| TB-02 | Order left to right | Bell, Refresh, Profile | [LOCKED] (bell in the theme slot) |
| TB-03 | Refresh is icon-only, no label | yes | [LOCKED] |
| TB-04 | Refresh stays for now, removed at final polish | yes | [LOCKED] |
| TB-05 | Refresh action | re-check notifications and platform status | [LOCKED] ("does the refresh thing"); exact scope [PROPOSED] |
| TB-06 | Icon button size | 32 x 32, icon 20px, radius 6px | [PROPOSED] |
| TB-07 | Gap between controls | 8px | [PROPOSED] |
| TB-08 | Right padding of the bar | 16px | [PROPOSED] |
| TB-09 | Tooltips for icon-only buttons | none; use `aria-label` only until the owner approves a tooltip | [OPEN] |
| TB-10 | Refresh feedback | icon rotates 360 degrees over 700ms ease-in-out per check; minimum 700ms visible; `aria-busy` while running | [PROPOSED] |

## 4. Layout
```
[ ... search bar (out of scope) ... ]   [Bell 32] 8 [Refresh 32] 8 [Profile slot: reserved width, see 10]  16 (edge)
```
- Vertical: all three controls are centered on the top bar's horizontal midline.
- Right edge: the profile slot ends 16px from the window's right edge.
- The profile slot width is reserved from first paint (10). The bell and refresh positions must be identical whether the pill is collapsed or expanded.
- Bell's red dot is inside the bell button's box (see 09), so it never changes layout.

## 5. States for Bell and Refresh buttons
| State | Background | Icon color | Other |
|---|---|---|---|
| Default | transparent | --text-secondary | |
| Hover | --bg-hover | --text-primary | |
| Pressed | --bg-pressed | --text-primary | scale 0.97, opacity 0.85 (07) |
| Focus-visible | transparent | --text-primary | 2px ring, 2px offset (13) |
| Disabled (refresh while running) | transparent | --text-muted | `aria-disabled`, no pointer events |
The bell's special coloring is in 03 section 5 and 09.

## 6. Electron drag-region safety (critical)
If the top bar is a window drag region (`-webkit-app-region: drag`), every interactive child must set `-webkit-app-region: no-drag` or clicks will be swallowed by the window frame.
1. Search the CSS: `Get-ChildItem src\renderer -Recurse -Include *.css | Select-String -Pattern 'app-region'`.
2. Report whether the top bar is a drag region.
3. If it is, set `no-drag` on the bell, refresh button, profile slot, dropdown, and panel.
Reference: https://www.electronjs.org/docs/latest/tutorial/custom-title-bar

## 7. Implementation notes
- Read the existing top bar component and styles first; reuse class names and structure where they are clean.
- Create small components: `IconButton`, `NotificationButton`, `RefreshButton`, `ProfileMenu`. Keep each file focused.
- Refresh handler calls the same function the existing button calls; do not change what it fetches. Add the visual state only.

## 8. Reference URLs
- Electron custom title bar and drag regions: https://www.electronjs.org/docs/latest/tutorial/custom-title-bar
- aria-busy: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-busy

## 9. Acceptance criteria
- Bell, Refresh, and Profile centers share the same y coordinate (0px difference).
- Button boxes are 32 x 32; gaps are exactly 8px; the profile slot right edge is 16px from the window edge.
- Collapsing or expanding the pill changes the x of bell and refresh by 0px.
- All three work by mouse and keyboard; the drag region does not intercept clicks.
- Refresh shows the spin state and returns to idle; no layout shift.

## 10. Boundaries
Always: 32px hit areas; tokens; `aria-label` ("Notifications", "Refresh") on icon buttons.
Ask first: tooltips; changing what refresh fetches; top bar height.
Never: touch the search bar; add new buttons; remove the refresh button; reorder the controls.

## 11. Out of scope
Search bar, sidebar header, window controls.
