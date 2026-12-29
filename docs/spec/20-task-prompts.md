---
file: 20-task-prompts.md
purpose: Ordered, ready-to-run task prompts for the agent. Each one names the files to read, the steps, the limits, the acceptance checks, and the report.
depends_on: [00]
last_updated: 2026-12-29
---

# 20. Task Prompts (run in order; one per session turn; wait for the owner between tasks)

Every task prompt starts with this preamble, then the task text.

PREAMBLE:
"Read `docs/spec/00-index.md`. Load `deskhub-router` and `deskhub-context-memory`. Follow the universal rules G1 to G13. Read only the spec files this task names. Before editing any file, list the files you will change and wait for my go-ahead. End with the standard completion report from 00 section 8."

---

## T0. Discovery (no edits)
Read: 00, 01, 05, 08, 14.
Do: (1) Confirm `docs/spec` has 21 files. (2) List npm scripts. (3) Report whether the window frame is native or custom and whether the top bar is a drag region. (4) Locate the top bar component and its CSS; report file paths and the current class names for the theme button, refresh button, and profile pill. (5) Show the current `tokens.css` token names. (6) Report how platform pages are embedded (BrowserView, WebContentsView, webview, or other) and their session partitions. (7) Report the Electron hardening checklist status (14 section 5) as a table. (8) Measure the current top bar height at 100%.
Do not edit. Acceptance: every item answered with file paths and evidence.

## T1. Palette proposal (no edits)
Read: 02, 03, 13.
Do: Show the proposed palette from 03 section 3 as a table with both themes and the contrast ratios computed with the formula in 03 section 7 (run it in a scratch script outside the repo). Add the unresolved items X-01 and C-08 with a recommendation each. Wait for my approval.
Acceptance: all text pairs reach 4.5:1, UI pairs 3:1, or the exception is listed.

## T2. Foundation: tokens, font, theme mechanism
Read: 03, 04, 05, 07, 12, 14.
Preconditions: palette approved; font package decision made (T-07).
Do: update `tokens.css` (map old tokens to new; keep old ones in use); add spacing, radius, type, and motion tokens; bundle Inter; implement the theme mechanism and persistence (12); add `scripts/contrast-check.mjs`.
Acceptance: static checks clean for touched files; contrast script exits 0; theme switch works; no flash on relaunch; Inter renders offline.

## T3. Icons and the weight decision
Read: 06, 03 section 5.
Preconditions: icon package decision (I-07).
Do: install icons per approval; build the comparison sheet for I-03 at 100%, 125%, 150%; present screenshots. Wait for the owner's weight choice. Then set the default in `IconContext`.
Acceptance: only Phosphor icons in scope; owner has chosen a weight.

## T4. Top bar shell
Read: 08, 05, 06, 07, 13.
Do: build `IconButton`; replace the theme button with the bell button (no panel yet, dot driven by a prop); restyle refresh with the spin state; leave the profile slot's existing control in place but reserve its width; handle drag regions.
Acceptance: section 9 of 08, measured; keyboard and focus verified; both themes.

## T5. Notification panel
Read: 09, 15, 07, 13, 14.
Preconditions: T4 approved; feed source decision (DATA-04) or use cached fixtures only.
Do: panel, scrim, carousel, states, focus management, data layer with validation and cache; refresh integration.
Acceptance: section 9 of 09 and section 7 of 15, measured; fixtures from 17 section 6.

## T6. Profile pill
Read: 10, 08, 07, 13.
Do: avatar-to-pill with reserved width, marquee, hover intent, focus behavior.
Acceptance: section 8 of 10; neighbors' x positions unchanged by 0px.

## T7. Profile dropdown (UI)
Read: 11, 10, 13, 07.
Preconditions: owner answers on DD-12 to DD-15 and DD-17, or accepts defaults.
Do: dropdown with the real current account and test fixtures behind a dev-only flag for 2, 3, 10 accounts; scroll snap; theme control; inactive Profile; Log out and Add account buttons calling stubbed handlers.
Acceptance: section 8 of 11, measured.

## T8. Accounts backend
Read: 16, 14.
Preconditions: A-14 to A-16 confirmed.
Do: SessionVault, switching, Add account via the existing OAuth flow, Log out, avatar change flow, offline caching.
Acceptance: section 8 of 16; security checks from 14 section 11.

## T9. Final QA sweep
Read: 17, 13, 02.
Do: run the full matrix on the top bar flow; run NVDA or Narrator checks; produce the report with every measured value; list any deviation.
Acceptance: all cells covered or listed; zero console errors.
