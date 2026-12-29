---
file: 19-decision-register-and-roadmap.md
purpose: Single table of every decision with status and default, the conflicts found, and the backlog for later phases.
depends_on: [00]
last_updated: 2026-12-29
---

# 19. Decision Register and Roadmap

## 1. How to use
When something is unclear, look here first. When the owner decides an [OPEN] or [PROPOSED] item, update its row (status becomes [LOCKED], add the date) and nothing else.

## 2. Conflicts and findings the owner must resolve
| ID | Finding | Why it matters | Default until decided |
|---|---|---|---|
| X-01 | Accent #3B9EFF on white is 2.79:1 (03) | Fails WCAG for 13px text and for focus rings on the light theme; a white label on an accent button also fails | Use `--accent-text` #1565C0 for text and rings on light; near-black label on accent fills; accent fills stay #3B9EFF |
| X-02 | "1.5px stroke" and "Phosphor Light" conflict (06) | Light is about 0.94px at 20px; Regular is 1.25px | Regular at 20px until the owner picks from the comparison sheet |
| X-03 | Reserved pill width leaves a gap at rest (10) | The owner required reserved space; the gap is the cost | Reserve `min(textW + 52, 220)` px, measured once |
| X-04 | Multi-account needs a vault on top of single-session supabase-js (16) | The account list cannot be real without it | Build only the current-account row until A-14 is confirmed |
| X-05 | "Bell in white" is invisible on the light theme | Color must adapt per theme | Near-black stroke with the same tonal fill on light |
| X-06 | Marquee that pauses on hover would never move (the pill only exists on hover) | An earlier suggestion to "pause on hover" was withdrawn | The marquee runs while expanded (10) |

## 3. All decisions
| ID | Topic | Value | Status | File |
|---|---|---|---|---|
| C-01 | Accent | #3B9EFF | LOCKED | 03 |
| C-02 | Light background | #FFFFFF | LOCKED | 03 |
| C-03 | Dark background | #0A0A0A | LOCKED | 03 |
| C-04 | Themes | light and dark only | LOCKED | 03 |
| C-05 | Unread dot is red | red | LOCKED | 03 |
| C-06 | Bell white with subtle gray tonal contrast | see 03 | LOCKED | 03 |
| C-07 | Surfaces, borders, text grays | palette in 03 | PROPOSED, needs approval | 03 |
| C-08 | Label on accent fill | #0A0A0A | OPEN | 03 |
| C-09 | Red hex | #E5484D | PROPOSED | 03 |
| C-10 | Accent as text and ring on light | #1565C0 | PROPOSED | 03 |
| T-01 | Typeface Inter | yes | LOCKED | 04 |
| T-02 | Sizes 12/13/15/20/24/32 | yes | LOCKED | 04 |
| T-03 | Weights 400/500/600 | yes | LOCKED | 04 |
| T-04 | Bundled locally | yes | LOCKED | 04 |
| T-05, T-06 | Line heights, letter spacing | table in 04 | PROPOSED | 04 |
| T-07 | Font package | @fontsource-variable/inter | OPEN (dependency) | 04 |
| S-01 | Spacing 4px grid | yes | LOCKED | 05 |
| S-02 | Control radius 6px | yes | LOCKED | 05 |
| S-03 | Card and panel radius 12px | yes | LOCKED | 05 |
| S-04 | Full pill only avatars and badges | yes | LOCKED | 05 |
| S-05 to S-07, S-09, S-10 | Borders, elevation, heights, hit area, z-index | see 05 | PROPOSED | 05 |
| S-08 | Top bar height | measure; default 56 | OPEN | 05 |
| I-01 | Phosphor | yes | LOCKED | 06 |
| I-02 | Icon sizes (20 locked) | 16/20/24 | LOCKED (20), PROPOSED (16, 24) | 06 |
| I-03 | Stroke weight | Regular default | OPEN | 06 |
| I-05 | No icon in theme control | yes | LOCKED | 06 |
| I-06 | Local icons | yes | LOCKED | 06 |
| I-07 | Icon package | @phosphor-icons/react | OPEN (dependency) | 06 |
| M-01 to M-05 | Press and panel motion | see 07 | LOCKED | 07 |
| M-06 to M-10 | Carousel, scrim, pill, dropdown, reduced motion | see 07 | PROPOSED | 07 |
| M-11 | CSS only vs Motion library | CSS only | OPEN | 07 |
| TB-01 to TB-05 | Top bar order and refresh | see 08 | LOCKED | 08 |
| TB-06 to TB-08, TB-10 | Sizes, gaps, refresh spin | see 08 | PROPOSED | 08 |
| TB-09 | Tooltips | none | OPEN | 08 |
| N-01 to N-08, N-10 | Bell, dot, panel behavior and radius | see 09 | LOCKED | 09 |
| N-09, N-11 to N-17 | Panel dimensions and rules | see 09 | PROPOSED | 09 |
| P-01 to P-05 | Pill behavior | see 10 | LOCKED | 10 |
| P-06 to P-14 | Pill geometry and timing | see 10 | PROPOSED | 10 |
| DD-01 to DD-10 | Dropdown order and rules | see 11 | LOCKED | 11 |
| DD-11, DD-16 | Width 360, motion | see 11 | PROPOSED | 11 |
| DD-12 to DD-15, DD-17 | X button, current in list, theme control form, inactive look, long name | see 11 | OPEN | 11 |
| TH-01, TH-02 | Themes, control location | see 12 | LOCKED | 12 |
| TH-03, TH-04, TH-07, TH-08 | Mechanism details | see 12 | PROPOSED | 12 |
| TH-05, TH-06 | First launch default, System option | see 12 | OPEN | 12 |
| A-01 to A-05 | Accessibility targets | see 13 | PROPOSED | 13 |
| SEC-01 to SEC-04, SEC-06 | Encryption and hardening | see 14 | PROPOSED | 14 |
| SEC-05 | SQLite encryption | not now | OPEN | 14 |
| DATA-01, DATA-02 | Offline-first, server updates | see 15 | LOCKED | 15 |
| DATA-03, DATA-04 | Local events, feed source | see 15 | OPEN | 15 |
| DATA-05 to DATA-08 | Fetch schedule, cache, retry, failure UX | see 15 | PROPOSED | 15 |
| A-10 to A-12 | Accounts list, Add account, avatar change | see 16 | LOCKED | 16 |
| A-13, A-17, A-18 | Switching, avatar storage, cached profile | see 16 | PROPOSED | 16 |
| A-14 to A-16 | Vault, log out scope, confirmation | see 16 | OPEN | 16 |

## 4. Open decisions to ask the owner (in this order)
1. Approve or edit the palette grays (C-07). [Blocks all UI work]
2. Icon weight from the comparison sheet (I-03).
3. Accent contrast approach (X-01, C-08, C-10).
4. Confirm multi-account is wanted now (A-14), and Log out behavior (A-15, A-16).
5. Dropdown details: current account repeated in the list (DD-13), theme control form (DD-14), inactive Profile look (DD-15), long names (DD-17), X button (DD-12).
6. Notification feed source (DATA-04) and local events (DATA-03).
7. Dependencies: font and icon packages (T-07, I-07).
8. First-launch theme (TH-05); tooltips (TB-09); top bar height (S-08).

## 5. Roadmap
Phase 1 (current): foundations (tokens, type, icons, theme) and the top bar: bell and panel, refresh, profile pill, profile dropdown. Order is in 20.
Phase 2 (not assigned): platform grid and cards, recently used row, hero banner, filter chips, sidebar.
Phase 3: Settings page and wiring the Profile button; removing the refresh button at final polish.

## 6. Backlog from the first review (observations only; not approved; do not act)
1. The hero banner uses a gradient and consumes vertical space; it pushes platforms down.
2. "Recently used" repeats the same four platforms as the grid below it.
3. Six controls (filters, view toggle, Add Platform) share one line with the section heading; hierarchy is unclear.
4. Platform cards have unequal heights and misaligned status rows; the last grid row leaves a gap.
5. Icon treatment is mixed: brand marks beside generic glyphs.
6. Soft decorative card shadows read as cheap against the owner's standard.
