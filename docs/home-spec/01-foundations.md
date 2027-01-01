# 01 Foundations

All numbers are CSS pixels. Design window: **1536 × 816** (a 1920 × 1080 screen at 125% Windows scaling).
Put every value below in one tokens file. No colour, radius, duration or font size may be typed anywhere else.

## Colours (light theme; this is the designed theme)
| Token | Value | Used for |
|---|---|---|
| `--frame` | #F4F5F7 | window behind everything: title strip and rail |
| `--page` | #FFFFFF | the white panel, cards, focused fields |
| `--soft` | #F4F6F9 | resting fields, soft buttons, preview background |
| `--border` | #E8EAEE | card and panel edges |
| `--border-soft` | #EBEDF1 | resting search bar edge |
| `--border-strong` | #E3E6EA | focused search bar, menus, popups |
| `--hair` | #EEF0F3 | divider lines |
| `--ink` | #111418 | main text, main buttons |
| `--label` | #3F4652 | rail labels |
| `--muted` | #5F6773 | second text, resting icons |
| `--faint` | #8A93A0 | card numbers, version, shortcut letters |
| `--placeholder` | #6B7280 | search placeholder |
| `--sky` | #0EA5E9 | small lines, dots, focus ring. Never a large fill |
| `--sky-text` | #0369A1 | blue words, Work account chip |
| `--sky-bg` | #E7F6FD | account chip hover |
| `--sky-line` | #BFE6F9 | Continue card edge, card hover edge |
| `--red` | #C42B1C | remove actions only |
| `--dash` | #CBD2DB | dashed "add" cards |
| `--hover` | #E9EBEF | hover circle on the frame |

Dark theme is **not designed yet**. Do not restyle it. The theme button keeps doing what it does today.

## Type
Fonts are in `assets/fonts/`, bundled locally with `@font-face`. No CDN.
| Use | Font | Size | Weight |
|---|---|---|---|
| Greeting | Inter Display | 24, letter-spacing -0.2 | 600 |
| Continue title, dialog title | Inter | 18 | 600 |
| Search text and placeholder | Inter | 16 | 400 |
| Card name, layout name | Inter | 15 | 600 |
| Tabs, buttons | Inter | 14 | 500, active 600 |
| Rail label | Inter | 13.5 | 500, active 600 |
| Detail line | Inter | 13 | 400 |
| Address, account, hints | Inter | 12 | 400 |
| Small caps label | Inter | 11, letter-spacing 0.8, uppercase | 600 |
| Keycap, card number | Inter | 11 | 500 |

One line only for names and addresses: cut with an ellipsis.

## Corners
Smooth corners, on every rounded box:
```css
.r20 { border-radius: 20px; corner-shape: superellipse(1.5); }
@supports not (corner-shape: superellipse(1.5)) { .r20 { border-radius: 15px; } }
```
`corner-shape` needs Chromium 139 or newer (Electron 38 ships Chromium 140). If yours is older, use the fallback and say so.
| Token | Radius | Fallback | Used for |
|---|---|---|---|
| page | 28 | 21 | white panel, add dialog, open rail right corners |
| large | 24 | 18 | search bar, top-row cards, popups (paste, peek) |
| card | 20 | 15 | platform cards, menus |
| control | 16 | 12 | buttons, fields, chips |
| tile | 12 | 9 | icon tiles, previews, menu rows |
| key | 8 | 6 | keycaps |

Nested rule: inner radius = outer radius − padding (card 24, padding 12, picture 12, pane 8).
True circles (rail circle, account orb, dots, round arrow buttons) and the rail capsule use `border-radius: 9999px` without `corner-shape`.

## Shadows
| Token | CSS |
|---|---|
| `--sh-1` (panel, active circle) | `0 1px 3px rgba(11,18,32,.07)` |
| `--sh-2` (hovered card, menus, popups) | `0 10px 28px rgba(11,18,32,.13)` |
| `--sh-3` (open rail) | `10px 0 32px rgba(11,18,32,.16)` |

Resting cards have **no** shadow.

## Motion
Curve for all: `cubic-bezier(0.2, 0, 0, 1)`. Animate only `transform` and `opacity` (colour changes may use `transition`). Only exceptions: the rail width 56 → 224, its circle stretching into a capsule, and the white panel moving when the rail is pinned.
| What | Time |
|---|---|
| hover colour, lift | 120 ms |
| press down (scale .97; icon buttons .96) | 80 ms |
| release | 160 ms |
| rail: wait, then open | 120 + 200 ms |
| rail: wait, then close | 300 + 160 ms |
| gliding highlight, second page | 240 ms |
| popup in (opacity 0→1, translateY 4→0) | 160 ms; out 120 ms |
| peek wait | 500 ms |

`prefers-reduced-motion: reduce`: no movement and no scaling. Colour and opacity changes happen at once.

## Every clickable thing has these states
Rest → hover (up 1 px; icons get a `--hover` circle; rail items do not lift) → press (scale .97) → release.
Keyboard focus: `:focus-visible { outline: 2px solid var(--sky); outline-offset: 2px; }` on everything **except the search field**, which has no outline.
Disabled: icon or text #B9C0CA, no hover, default cursor.

## Cursor shapes
| Over | CSS cursor |
|---|---|
| empty page, panel, frame | `default` |
| buttons, cards, tabs, rail items, chips, menu rows, Continue preview | `pointer` |
| search field, name and address fields | `text` |
| card being dragged | `grabbing` |
| disabled control | `default` |
| title strip | `default` (it drags the window) |

## Targets
Smallest click target 32 × 32, even when the icon is 16.

## Window sizes other than 1536 × 816
- Rail 56 and title strip 44 never change size. Cards never stretch.
- Columns `n` = the largest of 6, 5, 4, 3 where `n*192 + (n-1)*16` fits in `window width - 304`.
  Column width: 6 = 1232, 5 = 1024, 4 = 816, 3 = 608.
- The column is centred on the **window**: `left = (window width - column) / 2`.
- Top row: Continue is always 608. Items that do not fit move to the second page.
- Below 5 columns, hide the hint sentence about dragging; below 4, hide all hints. The version stays.
- The white panel scrolls vertically if needed. Title strip, rail and search bar stay put.
- Minimum window: 912 × 600.
- Check 100%, 125% and 150% Windows scaling.

## Keyboard (home page)
| Keys | Action | Only when |
|---|---|---|
| Ctrl+K | focus search | always |
| Ctrl+B | pin or unpin rail | always |
| Enter | open ringed search match; else the focused card; else Resume | nothing else uses Enter |
| 1 to 9 | open card 1 to 9 of what is shown | not typing |
| Ctrl+V | add the copied link | no field is focused and the clipboard is a web link |
| Ctrl+Enter | ask once, or open beside | ask once when the search field has focus and text; open beside when a card has focus |
| B, A, F2, Del | open beside, open as, rename, remove | a card is hovered or keyboard-focused, not typing |
| Ctrl+Z | undo remove | the undo bar is showing |
| Space | keep peek open | peek is showing |
| Esc | close popup; else clear search; else leave search; else clear selection | in that order, one per press |
| Shift + wheel | next or previous top-row page | pointer over top row |

When a website page has keyboard focus, these do not steal keys from it, except Ctrl+K and Ctrl+B if they already work that way today.
