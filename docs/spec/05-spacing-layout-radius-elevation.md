---
file: 05-spacing-layout-radius-elevation.md
purpose: Locks the spacing grid, radius rules, borders, elevation, z-index, and control sizes.
depends_on: [00, 02, 03]
last_updated: 2026-12-29
---

# 05. Spacing, Layout, Radius, Elevation

## 1. Objective
Every distance, corner, and layer comes from a short list so the UI has a visible rhythm.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| S-01 | Spacing scale | 4, 8, 12, 16, 20, 24, 32, 40 px | [LOCKED] |
| S-02 | Radius, controls (buttons, inputs, chips, icon buttons) | 6px | [LOCKED] |
| S-03 | Radius, cards, panels, dropdowns | 12px | [LOCKED] |
| S-04 | Full pill radius | avatars and status badges only | [LOCKED] |
| S-05 | Borders | 1px, color from tokens | [PROPOSED] |
| S-06 | Elevation by surface steps and borders; shadow only on floating panels | section 4 | [PROPOSED] |
| S-07 | Control heights: 28, 32, 40 | 32 default | [PROPOSED] |
| S-08 | Top bar height | measure current; default 56px | [OPEN] |
| S-09 | Icon button hit area | 32 x 32 | [PROPOSED] |
| S-10 | Z-index scale | section 5 | [PROPOSED] |

## 3. Spacing and sizing tokens
```css
--space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
--space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;
--radius-control: 6px; --radius-card: 12px; --radius-pill: 9999px;
--control-h-sm: 28px; --control-h: 32px; --control-h-lg: 40px;
--hit-icon: 32px;
```
Rules:
- Padding, margin, and gap use only space tokens. Sizes of components (heights, widths) use the numbers in each component file; those are also multiples of 4 unless a file says otherwise.
- Use integer pixels. Avoid `transform: translate(-50%, -50%)` for centering (it can land on half pixels); use flex or grid centering.
- A circular element (avatar, notification dot, carousel dot) is a circle by geometry. Rule S-04 restricts pill-shaped containers, not circles.
- Icon buttons are rounded rectangles with 6px radius, not circles (consequence of S-02 and S-04).

## 4. Elevation [PROPOSED]
- Level 0: `--bg-base`, no border.
- Level 1: `--bg-raised` plus `1px solid var(--border-subtle)` (cards).
- Level 2: floating (dropdown, modal panel): `--bg-raised`, 1px border, `box-shadow: var(--shadow-panel)`.
- No other shadows. No inner glows. No blurred drop shadows on cards.

## 5. Z-index scale [PROPOSED]
| Layer | z-index |
|---|---|
| Content | 0 |
| Top bar | 100 |
| Dropdown (profile) | 1000 |
| Scrim | 1100 |
| Modal panel (notifications) | 1200 |
| Toast (future) | 1300 |
Only one floating surface is open at a time (opening one closes the other).

## 6. Top bar measurement task (S-08)
1. Measure the current top bar height at 100% scaling and report it.
2. Default: 56px (content centered; 1px bottom border in `--border-subtle`).
3. Do not change the top bar height unless the owner approves; if the measured height differs from 56, keep the measured height and report.

## 7. Reference URLs
- Vercel Geist spacing and layout concepts: https://vercel.com/geist/introduction
- CSS box sizing: https://developer.mozilla.org/en-US/docs/Web/CSS/box-sizing
- Windows display scaling (for testing): https://support.microsoft.com/windows (search "change display scale")

## 8. Acceptance criteria
- All padding, margin, gap values in touched CSS are space tokens.
- Computed radius: controls 6px, cards and panels 12px.
- No shadow other than `--shadow-panel` on floating panels.
- z-index values only from section 5.

## 9. Verification
```powershell
# padding/margin/gap with raw px (review each hit; every hit must use a token)
Get-ChildItem src\renderer -Recurse -Include *.css | Select-String -Pattern '(padding|margin|gap)[^;]*\b\d+px'
# box-shadow other than the panel token
Get-ChildItem src\renderer -Recurse -Include *.css | Select-String -Pattern 'box-shadow:\s*(?!var\(--shadow-panel\)|none)'
```

## 10. Boundaries
Always: tokens; box-sizing border-box; integer pixels.
Ask first: any size not in these files; changing top bar height.
Never: arbitrary px values; decorative shadows; gradients; pill-shaped buttons.

## 11. Out of scope
Sidebar width, platform card grid metrics (backlog in 19).
