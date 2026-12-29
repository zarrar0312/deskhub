---
file: 07-motion-and-interaction.md
purpose: Locks durations, easing, press feedback, panel and carousel motion, and reduced-motion behavior.
depends_on: [00, 02]
last_updated: 2026-12-29
---

# 07. Motion and Interaction

## 1. Objective
Motion that feels instant, calm, and exact. It confirms an action; it never delays one.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| M-01 | Button press | scale 0.97, opacity 0.85, 100 to 120ms ease-out, begins within 100ms of input | [LOCKED] |
| M-02 | Button release | back to scale 1 and opacity 1 with a slight spring | [LOCKED] |
| M-03 | Press scale range | 0.95 to 0.98 | [LOCKED] |
| M-04 | Notification panel open | 200ms ease-out, scale 0.96 to 1, opacity 0 to 1 | [LOCKED] |
| M-05 | Notification panel close | 160ms ease-in, reverse of open | [LOCKED] |
| M-06 | Carousel slide | 240ms soft ease, no overshoot | [PROPOSED] |
| M-07 | Scrim fade | 200ms in, 160ms out | [PROPOSED] |
| M-08 | Profile pill expand | 200ms ease-out | [PROPOSED] |
| M-09 | Profile dropdown open/close | 160ms / 120ms | [PROPOSED] |
| M-10 | Reduced motion | section 5 | [PROPOSED] (required by WCAG practice) |
| M-11 | Implementation | plain CSS transitions; no animation library | [OPEN] adding Motion (motion.dev) needs approval |

## 3. Tokens
```css
--dur-press: 110ms;  --dur-release: 180ms;
--dur-open: 200ms;   --dur-close: 160ms;
--dur-carousel: 240ms;  --dur-dropdown-in: 160ms;  --dur-dropdown-out: 120ms;
--dur-hover: 120ms;
--ease-out:  cubic-bezier(0.23, 1, 0.32, 1);
--ease-in:   cubic-bezier(0.55, 0.055, 0.675, 0.19);
--ease-soft: cubic-bezier(0.32, 0.72, 0, 1);
--ease-spring: cubic-bezier(0.34, 1.2, 0.64, 1);   /* slight overshoot, about 4% */
```
Only animate `transform` and `opacity` (and `width` for the pill, see 10). Never animate `top`, `left`, `height`, or box-shadow.

## 4. Patterns

Button press (applies to icon buttons, text buttons, rows):
```css
.btn { transition: transform var(--dur-release) var(--ease-spring), opacity var(--dur-release) var(--ease-spring), background-color var(--dur-hover) ease; }
.btn:active { transform: scale(0.97); opacity: 0.85; transition-duration: var(--dur-press); transition-timing-function: var(--ease-out); }
```
Hover changes background only (`--bg-hover`). Focus-visible shows the ring (13), never animates.

Panel open and close (React, mounted conditionally): use a state machine `closed -> entering -> open -> closing -> closed`.
1. Mount with `data-state="entering"` (opacity 0, scale 0.96).
2. After two animation frames set `data-state="open"` (opacity 1, scale 1). Transition: `var(--dur-open) var(--ease-out)`.
3. On close set `data-state="closing"`; transition `var(--dur-close) var(--ease-in)` back to opacity 0, scale 0.96.
4. Unmount on `transitionend` of the panel, with a timeout fallback of `--dur-close + 40ms`.
Transform origin: center for the notification panel; top right for the profile dropdown.
Use `inert` on the page behind a modal while open.

Carousel: slides in a flex track; `transform: translateX(calc(var(--i) * -100%))`; transition `var(--dur-carousel) var(--ease-soft)`. Non-current slides get the `inert` attribute so hidden content is not focusable.

## 5. Reduced motion [PROPOSED]
```css
@media (prefers-reduced-motion: reduce) {
  * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
```
Then restore a 100ms opacity-only fade for panel open and close. The username marquee does not run (10). The refresh spinner becomes a static state change. Do not remove state changes, only movement.

## 6. Performance rules
- No layout thrash: read measurements once, then write.
- No `will-change` except on the panel while it is animating; remove it afterward.
- Target 60fps; check with the DevTools Performance panel for dropped frames during open, close, and carousel moves.

## 7. Reference URLs
- prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- CSS transitions: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_transitions
- `inert` attribute: https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert
- WCAG 2.2 animation from interactions: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- Motion library (only if approved): https://motion.dev

## 8. Acceptance criteria
- Measured: press begins within 100ms (DevTools Performance or a Playwright `performance.now()` delta between `pointerdown` and the first style change).
- Panel open computed `transition-duration` 200ms, close 160ms; scale starts at 0.96.
- Carousel computed duration 240ms; no overshoot.
- With reduced motion enabled in Windows (Settings > Accessibility > Visual effects > Animation effects off), nothing translates, scales, or loops.
- No layout shift (Cumulative layout shift 0 during interactions; verify neighbors' bounding boxes do not change).

## 9. Boundaries
Always: duration and easing from tokens; reduced-motion support; transform and opacity only.
Ask first: adding an animation library; any new animation.
Never: animation longer than 300ms for UI feedback; bouncy overshoot beyond 5%; auto-playing looping motion except the marquee (10); animation that delays input.

## 10. Out of scope
Page transitions, loading skeletons, platform card hover effects.
