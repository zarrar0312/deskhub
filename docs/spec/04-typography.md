---
file: 04-typography.md
purpose: Locks the typeface, type scale, weights, line heights, and offline bundling.
depends_on: [00, 02]
last_updated: 2026-12-29
---

# 04. Typography

## 1. Objective
One typeface, one scale, no exceptions. Text must look engineered: consistent rhythm, crisp rendering, no off-scale sizes.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| T-01 | Typeface | Inter, single family | [LOCKED] |
| T-02 | Sizes (px) | 12, 13, 15, 20, 24, 32 | [LOCKED] |
| T-03 | Weights | 400, 500, 600 only; no 700 | [LOCKED] |
| T-04 | Bundled locally (offline app) | yes | [LOCKED] |
| T-05 | Line heights | table in section 3 | [PROPOSED] |
| T-06 | Letter spacing | table in section 3 | [PROPOSED] |
| T-07 | Package | `@fontsource-variable/inter` | [OPEN] new dependency needs approval |

## 3. Scale
| Token | Size | Line height | Weight | Letter spacing | Use |
|---|---|---|---|---|---|
| --text-12 | 12px | 16px | 400 or 500 | 0 | Timestamps, badges, hints |
| --text-13 | 13px | 20px | 400 or 500 | 0 | Secondary text, buttons, email |
| --text-15 | 15px | 24px | 500 or 600 | 0 | Titles inside cards, usernames, body |
| --text-20 | 20px | 28px | 600 | -0.01em | Panel titles |
| --text-24 | 24px | 32px | 600 | -0.015em | Section headings |
| --text-32 | 32px | 40px | 600 | -0.02em | Hero |

Rules:
- Only these six sizes exist. Any other `font-size` is a defect.
- Weight 500 for labels and titles inside controls and cards; 600 for headings and the username; 400 for body.
- Numbers that change (counts, times) use `font-variant-numeric: tabular-nums`.
- Never use italic, underline for emphasis, or all caps.

## 4. Font stack
```css
--font-sans: "Inter Variable", Inter, "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
html { font-family: var(--font-sans); font-synthesis: none; text-rendering: optimizeLegibility; font-optical-sizing: auto; }
```
`font-synthesis: none` prevents fake bold or italic.

## 5. Bundling for offline use (PROPOSED path, needs dependency approval T-07)
1. Run `npm view @fontsource-variable/inter version license` and report the license (expected SIL OFL 1.1, which permits bundling and redistribution).
2. After approval: `npm install @fontsource-variable/inter`.
3. Import once in the renderer entry: `import "@fontsource-variable/inter";`
4. Confirm Vite emits the woff2 files into the build and that the Content Security Policy allows `font-src 'self'` (and `data:` only if needed).
5. Test with the network disabled: `Get-NetAdapter` then disable Wi-Fi manually, or block in the firewall; the font must still render.
Alternative without a dependency: download the official Inter release from https://github.com/rsms/inter/releases, copy the variable woff2 into `src/renderer/assets/fonts/`, and declare `@font-face` with `font-display: block`.

## 6. Reference URLs
- Inter: https://rsms.me/inter/
- Inter source and license: https://github.com/rsms/inter
- Fontsource Inter: https://fontsource.org/fonts/inter
- font-variant-numeric: https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric
- font-synthesis: https://developer.mozilla.org/en-US/docs/Web/CSS/font-synthesis

## 7. Acceptance criteria
- Computed `font-family` of every in-scope text node starts with Inter.
- Every computed `font-size` is in {12, 13, 15, 20, 24, 32}px; every `font-weight` in {400, 500, 600}.
- The app renders Inter with the network disabled.
- No text is clipped or overlaps at 100%, 125%, 150% scaling.

## 8. Verification
```powershell
# off-scale font sizes in renderer CSS (heuristic; review each hit)
Get-ChildItem src\renderer -Recurse -Include *.css | Select-String -Pattern 'font-size:\s*(?!var\()'
# forbidden weights
Get-ChildItem src\renderer -Recurse -Include *.css | Select-String -Pattern 'font-weight:\s*(700|800|900|bold)'
```

## 9. Boundaries
Always: use `var(--text-*)` tokens.
Ask first: adding a dependency; changing line heights; adding a second typeface (never recommended).
Never: raw px font sizes in components; weights outside 400/500/600; system fonts as the primary face.

## 10. Out of scope
Monaco and xterm editor fonts (they keep their own monospace settings).
