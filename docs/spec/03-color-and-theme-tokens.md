---
file: 03-color-and-theme-tokens.md
purpose: Full palette for light and dark, token names, contrast math, and the tokens.css block.
depends_on: [00, 02]
last_updated: 2026-12-29
---

# 03. Color and Theme Tokens

## 1. Objective
Define every color the app may use, for exactly two themes, as CSS custom properties in `src/renderer/styles/tokens.css`. Nothing else may contain a hex value.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| C-01 | Accent | #3B9EFF | [LOCKED] |
| C-02 | Light base background | #FFFFFF | [LOCKED] |
| C-03 | Dark base background | #0A0A0A | [LOCKED] |
| C-04 | Themes supported | light, dark only | [LOCKED] |
| C-05 | Unread dot color | red | [LOCKED] (exact hex is C-09) |
| C-06 | Bell drawn in white with a subtle gray tonal contrast, not a gradient | see section 5 | [LOCKED] |
| C-07 | Raised surfaces, borders, text grays | section 3 table | [PROPOSED] owner must approve before they are applied |
| C-08 | Label color on accent fills | #0A0A0A in both themes | [OPEN] see section 4 |
| C-09 | Red hex | #E5484D | [PROPOSED] |
| C-10 | Accent used as text or focus ring on light theme | #1565C0 | [PROPOSED] see section 4 |

## 3. Palette (PROPOSED values; apply only after owner approval, Task T1 in file 20)
| Token | Light | Dark | Role |
|---|---|---|---|
| --bg-base | #FFFFFF | #0A0A0A | App background, top bar |
| --bg-raised | #FAFAFA | #111111 | Cards, panels, dropdowns |
| --bg-raised-2 | #F5F5F5 | #171717 | Inputs, icon wells, nested surfaces |
| --border-subtle | #E5E5E5 | #262626 | Hairlines, card borders |
| --border-strong | #D4D4D4 | #333333 | Hover borders, scrollbar thumb |
| --text-primary | #0A0A0A | #EDEDED | Titles, body |
| --text-secondary | #525252 | #A1A1A1 | Supporting text |
| --text-muted | #737373 | #8A8A8A | Timestamps, hints |
| --accent | #3B9EFF | #3B9EFF | Fills, active states |
| --accent-text | #1565C0 | #3B9EFF | Accent used as text or focus ring |
| --on-accent | #0A0A0A | #0A0A0A | Label on accent fill |
| --danger | #E5484D | #E5484D | Unread dot, destructive |
| --scrim | rgba(0,0,0,0.40) | rgba(0,0,0,0.60) | Behind modal panel |
| --shadow-panel | 0 8px 24px rgba(0,0,0,0.12) | 0 8px 24px rgba(0,0,0,0.50) | Dropdown and panel only |

Derived tokens (computed, not hard-coded):
```css
--bg-hover:   color-mix(in srgb, var(--text-primary) 6%,  transparent);
--bg-pressed: color-mix(in srgb, var(--text-primary) 10%, transparent);
--accent-subtle: color-mix(in srgb, var(--accent) 14%, transparent);
```

## 4. Contrast findings (computed with the WCAG 2.2 relative-luminance formula; re-verify with the script in section 7)
| Pair | Ratio | Needs | Result |
|---|---|---|---|
| #3B9EFF on #FFFFFF | 2.79:1 | 4.5 text, 3.0 UI | FAIL |
| #3B9EFF on #0A0A0A | 7.09:1 | 4.5 | pass |
| #0A0A0A on #3B9EFF (label on accent fill) | 7.09:1 | 4.5 | pass |
| #FFFFFF on #3B9EFF (white label on accent fill) | 2.79:1 | 4.5 | FAIL |
| #1565C0 on #FFFFFF | 5.75:1 | 4.5 | pass |
| #E5484D on #FFFFFF | 3.91:1 | 3.0 UI | pass (not for text) |
| #E5484D on #0A0A0A | 5.06:1 | 3.0 UI | pass |
| #737373 on #FFFFFF | 4.74:1 | 4.5 | pass (thin margin) |
| #525252 on #FFFFFF | 7.8:1 | 4.5 | pass |
| #8A8A8A on #0A0A0A | 5.7:1 | 4.5 | pass |
| #A1A1A1 on #0A0A0A | 7.6:1 | 4.5 | pass |

Consequences:
1. On the light theme the locked accent #3B9EFF cannot be used for 13px text (for example "Mark all as read") or for a focus ring that must reach 3:1. Hence C-10: use `--accent-text` for text and rings on light.
2. A white label on an accent-filled button fails. Hence C-08: the default label is near-black. If the owner prefers white labels, the accent fill on light theme must be darker; that changes C-01 and needs the owner's decision. Do not decide this yourself. Implement the default and report it.
3. Muted text on raised surfaces has slightly less contrast than on base. Verify each combination.

## 5. The bell color rule (C-06)
Dark theme: the bell is white with a soft gray tonal fill (two tones of one hue, no gradient). Implement with Phosphor Duotone (stroke = currentColor, fill = currentColor at 20% opacity) or a two-tone SVG using `--icon-bell-stroke` (#FFFFFF) and `--icon-bell-fill` (rgba(255,255,255,0.10)).
Light theme: white would be invisible. Invert to near-black (`--text-primary`) stroke with the same tonal fill ratio. [PROPOSED]
See 06 for the weight decision.

## 6. tokens.css skeleton (adapt names to the existing file after reading it)
```css
:root, [data-theme="light"] {
  color-scheme: light;
  --bg-base: #FFFFFF;  --bg-raised: #FAFAFA;  --bg-raised-2: #F5F5F5;
  --border-subtle: #E5E5E5;  --border-strong: #D4D4D4;
  --text-primary: #0A0A0A;  --text-secondary: #525252;  --text-muted: #737373;
  --accent: #3B9EFF;  --accent-text: #1565C0;  --on-accent: #0A0A0A;
  --danger: #E5484D;
  --scrim: rgba(0,0,0,0.40);
  --shadow-panel: 0 8px 24px rgba(0,0,0,0.12);
}
[data-theme="dark"] {
  color-scheme: dark;
  --bg-base: #0A0A0A;  --bg-raised: #111111;  --bg-raised-2: #171717;
  --border-subtle: #262626;  --border-strong: #333333;
  --text-primary: #EDEDED;  --text-secondary: #A1A1A1;  --text-muted: #8A8A8A;
  --accent: #3B9EFF;  --accent-text: #3B9EFF;  --on-accent: #0A0A0A;
  --danger: #E5484D;
  --scrim: rgba(0,0,0,0.60);
  --shadow-panel: 0 8px 24px rgba(0,0,0,0.50);
}
```
Before editing, read the existing `tokens.css`, list tokens that already exist, map old names to new names, and propose the mapping. Do not delete old tokens still in use.

## 7. Contrast script (create only after the owner approves the palette)
Path: `scripts/contrast-check.mjs`. No dependencies.
```js
const hex = h => h.replace('#','').match(/.{2}/g).map(x => parseInt(x,16)/255);
const lin = c => c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055) ** 2.4;
const lum = h => { const [r,g,b] = hex(h).map(lin); return 0.2126*r + 0.7152*g + 0.0722*b; };
export const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((m,n)=>n-m); return (x+0.05)/(y+0.05); };
```
Run: `node scripts/contrast-check.mjs`. It must print every pair in section 4 plus every text-on-surface pairing, and exit non-zero if any text pair is below 4.5 or any UI pair below 3.0.

## 8. Reference URLs
- WCAG 2.2 contrast minimum: https://www.w3.org/TR/WCAG22/#contrast-minimum
- WCAG 2.2 non-text contrast: https://www.w3.org/TR/WCAG22/#non-text-contrast
- CSS custom properties: https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties
- color-mix(): https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix
- color-scheme: https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme

## 9. Acceptance criteria
- `tokens.css` defines every token in section 3 for both themes.
- `Select-String` finds zero hex colors outside `tokens.css` in files the task touched (command in 17).
- The contrast script exits 0.
- Switching theme changes every surface; no element keeps a stale color.

## 10. Boundaries
Always: use `var(--token)`; verify contrast with the script.
Ask first: any new token; any hex change; the C-08 and C-10 decisions.
Never: apply the PROPOSED palette before approval; use pure #000000 anywhere; add gradients; use opacity to fake a color that has a token.

## 11. Out of scope
Brand colors of third-party platforms (platform icons keep their own marks).
