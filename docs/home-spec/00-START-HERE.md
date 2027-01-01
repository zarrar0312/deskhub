# DeskHub Home: build spec. Start here.

You (Antigravity) are rebuilding the DeskHub home page, side rail, title bar and search bar.
The owner judges by eye and is strict. The pictures in `reference/` are the target.

## Paste this first (the owner copies it into Antigravity)

> Read `deskhub-spec/00-START-HERE.md` fully. Then do STEP 0 only and stop. Do not write code yet.

## Files

| File | What it holds | Read before step |
|---|---|---|
| `01-foundations.md` | colours, type, corners, shadows, motion, cursors, sizing | 1 |
| `02-shell.md` | title bar, side rail, account, theme, settings (features 1 to 3) | 2, 3 |
| `03-page-and-cards.md` | greeting, top row, tabs, cards, hints, list view, second page | 4, 5, 6 |
| `04-search-bar.md` | search bar (features 4 to 8) | 7, 8, 9, 10 |
| `05-smart-moves.md` | features 9 to 16 | 11, 12 |
| `06-organise.md` | features 17 to 20 | 9 |
| `07-logos.md` | real platform logos and automatic logos | 5 |
| `08-acceptance.md` | the tests | end of every step |

## Which source wins
1. The owner's newest message. 2. The numbers in these files. 3. The pictures. 4. Your own judgement (never for looks or behaviour).
If a file and a picture disagree, follow the file and say so in your report.
If something is not written anywhere, ask one short question. Do not invent it.

## Rules
1. One step at a time. After each step: run the app, take screenshots, report, STOP. Continue only when the owner says "go".
2. Work on a new git branch `home-redesign`. Commit after each approved step.
3. Never remove an existing feature, screen, login, account container, shortcut or setting. If a new design leaves no place for something that exists today, keep it and ask.
4. Do not touch: login and sign-in flows, account containers, plugins, connectors, local AI, split-pane engine internals. Use them; do not rewrite them.
5. No new npm package without asking. Already approved here: `@phosphor-icons/core` (MIT), only if you prefer it to the ready files in `assets/icons/`.
6. Desk Hub never takes an email or password itself. No telemetry. Nothing leaves the computer except normal loading of the websites the user adds.
7. Never say "done", "should work" or "matches" without a screenshot or a test result that shows it.
8. No extra gradients, glows, blue outlines, emoji, placeholder letters or new words on screen.
9. No DeskHub logo. Only the wordmark file `assets/deskhub-wordmark.svg`.
10. Sample data in the pictures (Mansoor, Work, Guest, Study, counts, times) is **sample data**. Show the user's real data. Never hard-code the samples.

## STEP 0: look first, no code
Report, in this order:
1. Framework, Electron version and Chromium version (`process.versions`).
2. How site pages are shown: `WebContentsView`, `BrowserView` or `<webview>`. Name the file.
3. Where these live (file paths): title bar, sidebar, home page, search bar, card list, account containers, split panes, settings, storage.
4. What is already stored about platforms, accounts, categories, saved layouts, recent sessions.
5. Existing keyboard shortcuts, and any clash with the table in `01-foundations.md`.
6. Which of the 22 features already partly exist.
7. What you would have to change that could break something.
8. Is the app used in dark mode today? If so, ask how the new shell should look in dark before step 2.
STOP.

## Steps
| Step | Build | Features |
|---|---|---|
| 1 | tokens, fonts, icons, corner style | none visible |
| 2 | window frame, title bar, white panel, rail at rest | 1 |
| 3 | rail hover and pin | 2, 3 |
| 4 | page header, top row (static, real data), tabs | part of 9, 22 |
| 5 | cards, add card, real logos, hint row | logos |
| 6 | list view, open-now filter, second page | 21, 22 |
| 7 | search bar look and typing feel | 4, 5 |
| 8 | search filtering the page | 6 |
| 9 | card menu, add, categories, remove (undo bar state from `04` feature 8) | 17, 18, 19, 20 |
| 10 | ask once; selection and undo inside the bar | 7, 8 |
| 11 | press feel, gliding highlight, cursor light, account wheel, paste, drag | 11 to 16 |
| 12 | rewind, peek | 9, 10 |
| 13 | full acceptance run | all |

## Report format after every step
```
STEP n
Done: <one line per item>
PASS/FAIL: <each line from 08-acceptance.md for this step>
Screenshots: <1536x816 at 100% app zoom, plus the hover or open state>
Different from the spec: <or "nothing">
Questions: <or "none">
```
