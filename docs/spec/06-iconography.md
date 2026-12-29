---
file: 06-iconography.md
purpose: Locks the icon library, weights, sizes, color rules, the icon inventory, and bundling.
depends_on: [00, 02, 03]
last_updated: 2026-12-29
---

# 06. Iconography

## 1. Objective
One icon family, drawn at one visual weight, bundled locally. Icons must look like they were drawn together.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| I-01 | Library | Phosphor Icons (MIT) | [LOCKED] (owner asked for a premium library; Phosphor was selected) |
| I-02 | Sizes | 16, 20, 24 px only; 20px for top-bar and panel controls | [LOCKED] for 20px; 16 and 24 [PROPOSED] |
| I-03 | Stroke weight | see section 3: conflict | [OPEN] |
| I-04 | Icon color | `currentColor` via text tokens | [PROPOSED] |
| I-05 | Theme toggle uses no icon | text only | [LOCKED] |
| I-06 | Bundled locally, no CDN | yes | [LOCKED] (offline app) |
| I-07 | Package | `@phosphor-icons/react` | [OPEN] new dependency needs approval |

## 3. The stroke-weight conflict (I-03). Read carefully.
Earlier notes asked for a "1.5px stroke, 20px" icon AND "Phosphor Light weight". These cannot both hold. Phosphor draws on a 256-unit grid; stroke widths are Thin 8, Light 12, Regular 16, Bold 24 units. At 20px render size:

| Weight | Stroke at 20px |
|---|---|
| Thin | 0.625px |
| Light | 0.94px |
| Regular | 1.25px |
| Bold | 1.875px |

None equals 1.5px. Light at 20px is below 1px and looks faint on 125% and 150% scaling.

Resolution procedure (the owner decides, do not choose yourself):
1. Build a throwaway comparison sheet (outside `src`, for example `docs/qa/icon-weights/index.html`, after approval) showing Bell, ArrowClockwise, CaretLeft, CaretRight, X, Check, Plus, PencilSimple at 20px in Light, Regular, and Duotone, on light and dark backgrounds.
2. Capture screenshots at 100%, 125%, 150% display scaling.
3. Present them to the owner and record the choice in 19.
Default until decided: Regular at 20px (closest to the requested 1.5px), Light only at 24px and above.

## 4. Icon inventory (Phosphor names; verify each exists in the installed version)
| Use | Icon | Notes |
|---|---|---|
| Notifications | Bell | Duotone or Regular; see 03 section 5 |
| Refresh | ArrowClockwise | |
| Close panel | X | |
| Carousel previous / next | CaretLeft / CaretRight | |
| Current account marker | Check | |
| Edit avatar badge | PencilSimple | 16px inside a 24px badge |
| Notification type: app update | ArrowCircleUp | inside 32px icon well |
| Notification type: info | Info | |
| Notification type: warning | WarningCircle | |
| Notification type: download | DownloadSimple | |
No icon exists for the theme toggle or for Profile, Log out, or Add account (text only). [LOCKED for theme toggle; PROPOSED for the others to stay minimal.]

## 5. Usage
```jsx
import { Bell } from "@phosphor-icons/react";
<Bell size={20} weight="regular" aria-hidden="true" />
```
- Decorative icons get `aria-hidden="true"`. The button that contains them gets `aria-label` (13).
- Use named imports only (tree shaking).
- Set a default once with `IconContext.Provider` (size 20, weight per I-03).

## 6. Bundling options
A. Package (needs approval): `npm view @phosphor-icons/react version license` then `npm install @phosphor-icons/react`.
B. No React package: `npm install @phosphor-icons/core` and copy only the needed SVGs to `src/renderer/assets/icons/`. File naming in that package: regular weight is `bell.svg`; other weights carry a suffix such as `bell-light.svg` (verify in the installed package). Inline them as components. Preserve the MIT license notice in `THIRD_PARTY_LICENSES.md`.

## 7. Reference URLs
- Phosphor catalog: https://phosphoricons.com/
- Phosphor React: https://github.com/phosphor-icons/react
- Phosphor core assets: https://github.com/phosphor-icons/core
- License (MIT): https://github.com/phosphor-icons/react/blob/master/LICENSE

## 8. Acceptance criteria
- Every in-scope icon is Phosphor, at 16, 20, or 24px, with one decided weight.
- Icon box is centered inside its 32 x 32 button (0px error at 100%).
- No icon is loaded from the network (check DevTools Network panel: zero icon requests).
- License notice added if assets were copied.

## 9. Boundaries
Always: `currentColor`; `aria-hidden` on decorative icons; one weight per context.
Ask first: dependency; any icon not in section 4; any size outside 16/20/24.
Never: mix icon libraries; use emoji as icons; recolor icons with raw hex; use CDN icon fonts.

## 10. Out of scope
Platform brand marks on cards (ChatGPT, Claude, and others); window controls.
