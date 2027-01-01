# 03 Home page and cards (with features 21 and 22)

Pictures: `deskhub-home.svg`, `deskhub-measurements.svg`, `deskhub-home-states.svg` panels 21, 22.
Column: **x 152 to 1384** (1232 = 6 cards of 192 + 5 gaps of 16). Coordinates are window coordinates.
"Baseline" means where the letters sit; match the screenshot to the picture within 1 px.

## Vertical map
| y | What |
|---|---|
| 60–116 | search bar (x 488–1048), see `04-search-bar.md` |
| 134–162 | greeting line and arrows |
| 176–368 | top row, height 192 |
| 386–424 | category tabs |
| 440–584 | card row 1 |
| 600–744 | card row 2 |
| 766–786 | hint row |

Check: 44 + 16 + 56 + 60 + 192 + 72 + 144 + 16 + 144 + 64 + 8 = 816.

## Header
Bell, refresh, the round arrows and the right-hand tab controls are placed from the **column's right edge** R (1384 at design size): bell centre R − 56, refresh R − 16, arrows R − 50 and R − 14. The clipped card starts at R + 16.
- Bell: icon 20 centred (1328, 88). Refresh: `arrow-clockwise` 20 centred (1368, 88). Both 32 targets, `--muted`. Same actions as today. The refresh target ends on x 1384.
- Greeting "Good morning | afternoon | evening, {name}": x 152, baseline 157, greeting style. 05:00–11:59 morning, 12:00–16:59 afternoon, else evening.
- 16 to the right, same baseline: "Pick up where you left off", 14, `--muted`.
- Arrow buttons: circles 28, white, 1 px `--border`, centres (1334, 148) and (1370, 148), `caret-left` and `caret-right` 14. Disabled arrow icon #B9C0CA.

## Top row (y 176, height 192, radius large, gap 16)
### Continue card: x 152, width 608, border 1.5 px `--sky-line`
- Picture of the panes: left 12, top 12, 360 × 168, radius 12, background `--soft`. Inner padding 4, gap 4 between panes, each pane white, radius 8.
  Each pane: logo tile 18 at (8, 8); name 11 / 500 at x 32, baseline 21; a line at y 31 (2 px `--sky` for the active pane, else 1 px); then grey bars 4 high #E9ECF0, every 12 from y 44, widths 82%, 60%, 72%, 45%, repeating. These bars are decoration, not a screenshot.
  Two panes: equal columns. Three panes: one tall left, two stacked right.
- Text column from x 540 (16 right of the picture) to 748:
  "CONTINUE" small caps `--sky-text`, baseline 204 · names joined with " + " 18 / 600, baseline 232 · "Side by side · 3 tabs" 13 `--muted`, baseline 254 · "Closed 12 minutes ago", baseline 273 · "Rewind" 11.5 / 500 `--muted` and "last 5" right-aligned `--faint`, baseline 298 · five ticks at y 305, each 40 × 3, 2 apart, current one `--sky`, others #DDE1E7.
- Resume button: x 540–748, y 316–356 (208 × 40), radius control, `--ink`; "Resume" 14 / 600 white at x 556; dark keycap "↵" (30 × 20, #2A2F37) at x 706, y 326.
- Click anywhere on the card except the rewind area = Resume.
- No earlier session: title "Nothing to continue yet", line "Open a card and it will wait here.", no picture bars, no ticks, button hidden.

### Saved layout card: x 776, width 400, 1 px `--border`
Picture left 12, top 12, 376 × 112. Name 15 / 600 at x 16, baseline 328. "3 panes · saved by you" 12 `--muted`, baseline 347. "Open" button x 1092–1164, y 324–356 (72 × 32), `--soft`, 13 / 600.
Card hover: lift 1 px, `--sh-2`. Right-click: Rename, Delete (same pattern as the card menu).

### Save this layout: x 1192, width 192
Background #FBFCFD, 1 px dashed `--dash` (4 4). Circle 40 white with `plus` 18 centred (1288, 248). "Save this layout" 14 / 600 centred, baseline 300. "Reopen your panes" / "in one click" 12 `--muted`, baselines 321 and 338.
Click: saves the current or last pane arrangement, asks for the name in place of the title, Enter saves. Nothing open: disabled.

### The clipped card
The first card of page 2 shows at the right: starts x 1400, cut by the panel edge, with a white fade over x 1448–1527. Its contents are not separately clickable; a click anywhere on it goes to page 2.

## Feature 22: second page of the top row
Trigger: right arrow, two-finger horizontal swipe, or Shift + wheel over the row. One gesture = one page, 240 ms slide. Left arrow goes back.
Page 2, same height and gaps:
| x | width | content |
|---|---|---|
| 152 | 400 | next saved layout (as above) |
| 568 | 608 | "Recently used": title 13 / 600 at (16, baseline 28); 4 rows from y 44, 35 apart: logo tile 24, name 13 / 500, time right-aligned 12 `--faint` |
| 1192 | 192 | Save this layout |

Page dots centred at x 768, y 374–380: active 18 × 6 `--ink`, other 6 × 6 #C9CFD7, 8 apart.
(The states picture draws these three narrower to fit its panel. Use the widths above.)
More saved layouts than fit: more pages.
No further saved layout: "Recently used" sits at x 152 (608) and Save this layout at x 776 (192). No further layout **and** nothing recently used: no arrows, no dots, no clipped card.

## Category tabs
- First tab x 152, baseline 407. Tab = name 14 (active 600 `--ink`, else 500 `--muted`) + 6 + count 12 (`--sky-text` active, `--faint` else). 28 between tabs. Click target height 32.
- Active underline 2 px `--sky` at y 422, as wide as name + count. Hairline 1 px `--hair` at y 424, x 152–1384.
- "All" first, then the user's categories in their order, then `plus` 14 + "New category" (14 / 500 `--muted`).
- Too many tabs: the tab strip scrolls sideways under a fade; the right-hand controls do not move.
- "Open now" pill: x 1204–1304, y 386–418, white, 1 px `--border`, radius control; 7 px `--sky` dot centred x 1220; label 13 / 500 at x 1230. Toggle: shows only platforms with open pages; on = `--soft` fill.
- Grid / list switch: x 1316–1384, y 386–418, `--soft`; selected half is a white 32 × 28 box; `squares-four` and `list` 17, centres x 1334 and 1367. Remember the choice.

## Platform card (192 × 144, radius card, padding 16)
Column `i`: x = 152 + 208·i. Row `j`: y = 440 + 160·j. White, 1 px `--border`, no shadow.
Inside, measured from the card's top left:
| Element | Position |
|---|---|
| logo tile 36 × 36, radius 12, fill #F7F8FA, 1 px #E9EBEF | 16, 16 (logo 20 inside) |
| number 1–9, 11 / 500 `--faint` | right edge 176, baseline 30 |
| name 15 / 600 | x 16, baseline 78 |
| address 12 `--muted` | x 16, baseline 96 |
| account chip: circle 20 | centre 26, 118 |
| account name 12 `--muted` | x 42, baseline 122 |
| 6 px `--sky` dot + "2 open" 12 / 500 `--sky-text` | right edge 176, baseline 122; only when pages are open |

- Chip: default account `--ink`, second (Work) #0369A1, third #475569, with the initial in white. Guest: white circle, 1 px dashed #AEB6C1, with `plus`.
- Local tools: address line "On this PC"; bottom line `cpu` 15 + "Runs offline". They use line icons (`chat-circle`, `lightning`, `cpu`), not logos.
- Hover: border 1.5 px `--sky-line`, lift 1 px, `--sh-2`, and a `dots-three` button appears (32 × 28 at card x 148, y 12, `--soft`) replacing the number.
- Click: open with the shown account. Middle click, or Ctrl+Enter while a **card** has focus: open beside. (Ctrl+Enter while the **search field** has focus is Ask once.)
- Order: the user's order. New cards go last.

## Add card
Same size, in the next free cell. #FBFCFD, 1 px dashed `--dash`. Circle 36 with `plus` 18 centred (96, 56). "Add platform" 14 / 600 centred, baseline 101. "or paste a link: Ctrl V" 12 `--muted`, baseline 120. Click opens feature 18.

## Hint row (y 766)
From x 152: [Ctrl] [K] Search · [1] to [9] Open a card · [Ctrl] [V] Add a copied link · "Drag one card onto another to open both side by side".
Keycaps 20 high, min 20 wide, padding 6, white, 1 px #E6E8EC, radius key, 11 / 500 `--muted`. 4 between keys, 8 before the label, 28 between groups. Labels 12 `--muted`, baseline 780.
Right: "DeskHub v{real version}" 12 `--faint`, right edge 1384.

## Feature 21: list view
Replaces the card grid from y 440, same column, same data and order, grouped by category with a small caps label (11 / 600 `--faint`, row height 20, 6 below each group).
Row: height 48, radius control, hover or focus `--soft`. Positions from the column's left edge (1232 wide):
logo tile 28 at 20 · name 14 / 600 at 62 · address 12.5 `--muted` at 260 · account chip at 760, name at 776 · open count at 1040 · number right edge 1212.
(The picture shows a narrower panel; these are the full-width positions.)
Every card action (menu, drag, select, wheel, peek) works on rows too.
Remove on a row: the row's content becomes "Remove {name}? Only the card goes." with Keep and Remove (76 × 32) at its right end; row height stays 48.

## Empty states
- A category with no cards: only the add card.
- No saved layouts: the saved layout card is not drawn; "Save this layout" takes x 776.
- Search with no match: see `04-search-bar.md`.
