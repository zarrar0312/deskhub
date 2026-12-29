---
file: 13-accessibility.md
purpose: Keyboard maps, ARIA roles, focus rules, target sizes, contrast, forced colors, and screen reader checks for every in-scope component.
depends_on: [00, 03, 07]
last_updated: 2026-12-29
---

# 13. Accessibility

## 1. Objective
Every control works by keyboard and screen reader, and meets WCAG 2.2 AA. Premium means precise for everyone.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| A-01 | Conformance target | WCAG 2.2 AA | [PROPOSED] |
| A-02 | Focus indicator | `:focus-visible` ring: 2px solid `--accent-text`, offset 2px, radius follows the element | [PROPOSED] |
| A-03 | Minimum target size | 32 x 32 (WCAG 2.5.8 requires 24 x 24) | [PROPOSED] |
| A-04 | Reduced motion honored | yes (07) | [PROPOSED] |
| A-05 | Windows forced colors | supported | [PROPOSED] |

## 3. Component map
| Component | Role and attributes |
|---|---|
| Bell button | `<button type="button" aria-label="Notifications">` or "Notifications, 3 unread" |
| Refresh button | `<button aria-label="Refresh" aria-busy>` |
| Notification panel | `role="dialog" aria-modal="true" aria-labelledby=<title id>`; focus trap; Escape closes |
| Carousel | region, `aria-roledescription="carousel"`; slides `role="group" aria-roledescription="slide" aria-label="n of N"` |
| Profile control | `<button aria-expanded aria-controls aria-label="Account: {name}">` (disclosure pattern) |
| Dropdown | `role="dialog" aria-label="Account"` (non-modal) |
| Accounts list | `<ul>` with `<button>` rows; current has `aria-current="true"` |
| Theme control | `role="radiogroup" aria-label="Theme"`; options `role="radio" aria-checked` |
| Inactive Profile button | `aria-disabled="true"` |

## 4. Keyboard map
| Key | Behavior |
|---|---|
| Tab / Shift+Tab | Visual order; modal traps focus |
| Enter, Space | Activate buttons |
| Escape | Close the topmost floating surface; return focus to its trigger |
| ArrowLeft / ArrowRight | Carousel previous and next (when carousel focused); radio group options |
| Home / End | Carousel first and last |
| ArrowUp / ArrowDown | Move between account rows |

## 5. Rules
- Never remove outlines without a replacement. Never use `outline: none` alone.
- Color is never the only signal: the unread dot also changes the bell's accessible name.
- Contrast: text 4.5:1, large text and UI components 3:1 (03 section 4).
- Live regions: one polite region for the carousel announcement and the refresh result ("Updated"); announce only on user action.
- Forced colors: use `currentColor` for icons, keep borders (not just fills) to delineate components, test with `@media (forced-colors: active)`; do not use `forced-color-adjust: none` except for the avatar image.
- Zoom: layout must hold at 200% text zoom (Windows Settings > Accessibility > Text size) without overlap.
- The page language is set (`<html lang="en">`).

## 6. Reference URLs
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Target size minimum: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- Focus appearance guidance: https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- APG patterns index: https://www.w3.org/WAI/ARIA/apg/patterns/
- forced-colors: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors
- NVDA (free screen reader for testing): https://www.nvaccess.org/

## 7. Acceptance criteria
- Complete the entire top-bar flow with the keyboard only (open and close notifications, page through the carousel, refresh, open the dropdown, move through accounts, change theme, Log out, Add account).
- Focus is always visible and never lost; closing a surface returns focus to its trigger.
- NVDA or Windows Narrator reads: bell name with unread count, panel title, slide "2 of 7", account name, current account, theme option states.
- Automated check (only if approved): `@axe-core/playwright` reports zero serious or critical violations. This is a new dependency; ask first.

## 8. Boundaries
Always: semantic elements first, ARIA second.
Ask first: any dependency for testing; changing the focus ring style.
Never: `tabindex` greater than 0; div buttons; hiding focus; trapping focus outside a modal.

## 9. Out of scope
Accessibility of out-of-scope screens (backlog in 19).
