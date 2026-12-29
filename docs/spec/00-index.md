---
file: 00-index.md
purpose: Entry point. Read first. Explains the pack, status tags, universal rules, reading order, report format.
last_updated: 2026-12-29
---

# DeskHub Specification Pack: Index and Operating Rules

## 1. What this pack is

Twenty-one files (00 to 20). Each file covers exactly one topic and contains every variable the agent needs for that topic: values, dimensions, states, behaviors, reference URLs, acceptance criteria, boundaries, and verification steps. The agent must not guess. Where a value is not in these files, the agent checks the codebase; if it is not there either, the agent stops and reports it as an open decision.

Audience: a coding agent (Google Antigravity) running locally on Windows.
Owner: Mansoor. He directs the work and does not write code. Reports must be in plain English and must quote measured values (px, ms, hex, ratios), because the owner inspects work at pixel level.

Owner standard (quote): "Modern Steve Jobs, 2026." Clean, minimal, atom-level detail, perfection mandatory. "Professional is premium": the product must look premium because it is precise and restrained, never because it is decorated. It must not look vibe-coded or cheap.

## 2. Where to put this pack

Copy this folder to `c:\Users\ASUS\Desktop\deskhub\docs\spec\`.
Verify: `Get-ChildItem c:\Users\ASUS\Desktop\deskhub\docs\spec -Filter *.md | Measure-Object` must report Count = 21.
Do not edit any spec file unless the owner approves. The one allowed edit: after the owner decides an open item, update its row in `19-decision-register-and-roadmap.md`.

## 3. Status tags (used in every file)

| Tag | Meaning | Agent behavior |
|---|---|---|
| [LOCKED] | The owner stated this directly. | Implement exactly. Never change. |
| [PROPOSED] | A default chosen to fill a gap. Not yet reviewed by the owner. | Implement it, keep it in a single token or constant so it is easy to change, and list it in the completion report under "Proposed values used". |
| [OPEN] | A decision the owner has not made, or a conflict. | Implement only the stated default behind one flag or constant. List it in the report. Never invent a different behavior. |

## 4. File map and routing

| # | File | Topic | Read when |
|---|---|---|---|
| 00 | 00-index.md | This file | Always |
| 01 | 01-product-and-scope.md | What DeskHub is, stack, current screen inventory, current phase scope | Always |
| 02 | 02-design-philosophy-and-quality-bar.md | Owner taste, principles, anti-patterns, pixel QA protocol | Any UI work |
| 03 | 03-color-and-theme-tokens.md | Palette, tokens, contrast math | Any UI work |
| 04 | 04-typography.md | Inter, scale, line heights, bundling | Any UI work |
| 05 | 05-spacing-layout-radius-elevation.md | 4px grid, radius, borders, shadows, z-index, sizes | Any UI work |
| 06 | 06-iconography.md | Phosphor, weights, sizes, icon list, bundling | Any icon |
| 07 | 07-motion-and-interaction.md | Timings, easing, press feedback, reduced motion | Any animation |
| 08 | 08-top-bar.md | Top bar layout and refresh button | Top bar |
| 09 | 09-notification-bell-and-panel.md | Bell, red dot, panel, carousel | Notifications |
| 10 | 10-profile-pill.md | Avatar to pill, reserved width, marquee | Profile pill |
| 11 | 11-profile-dropdown.md | Account dropdown | Profile dropdown |
| 12 | 12-theme-switching.md | Light and dark mechanism | Theme work |
| 13 | 13-accessibility.md | Keyboard, ARIA, contrast, focus, forced colors | Any UI work |
| 14 | 14-security-and-data-protection.md | Encryption, Electron hardening, tokens, updates | Any data, auth, IPC, or file work |
| 15 | 15-offline-updates-and-notification-data.md | Data model, fetch, cache, offline behavior | Notification data |
| 16 | 16-accounts-and-authentication.md | Supabase, multi-account, add, log out, avatar change | Accounts |
| 17 | 17-testing-and-verification.md | Tests, pixel measurement, fixtures, DPI matrix | Before reporting done |
| 18 | 18-skills-and-agent-workflow.md | Installed skills, loop, token discipline, git policy | Always |
| 19 | 19-decision-register-and-roadmap.md | Every decision with status, backlog | When unsure |
| 20 | 20-task-prompts.md | Ordered, ready-to-run task prompts | Starting a task |

Task routing (load at most three skills per task, see file 18):

| Task | Spec files to read |
|---|---|
| Color or theme | 02, 03, 12, 13 |
| Fonts or sizes | 02, 04, 05 |
| Icons | 02, 06 |
| Top bar | 01, 02, 03, 04, 05, 06, 07, 08 |
| Notification panel | 09, 15 plus the top-bar set |
| Profile pill | 10 plus the top-bar set |
| Profile dropdown | 11, 16 plus the profile pill set |
| Auth or accounts | 14, 16 |
| Anything touching data, IPC, files, or the network | 14 |
| Reporting "done" | 17 |

## 5. Universal rules (apply to every task)

G1. Read this index, then only the files the task needs. Do not re-read unchanged files.
G2. Never invent values, paths, commands, package names, or APIs. Discover them from the codebase or the official URLs listed in the file. If unknown, report it as [OPEN].
G3. Before editing, show the list of files you plan to change and wait for the owner's go-ahead.
G4. One component at a time. The owner reviews each before the next begins.
G5. No new dependency without approval (state name, version, license, size, purpose, and alternative).
G6. Do not change anything outside the task scope. The search bar, sidebar, hero banner, and platform grid are out of scope until assigned.
G7. Every visual value must come from a token (files 03, 04, 05, 07). A raw hex, raw font-size, or off-grid px value in component CSS is a defect.
G8. Never claim a check passed without running it. Quote the command and its output summary.
G9. After three failed attempts at the same problem, stop and ask.
G10. Verify every reference URL in a file before relying on it. If a URL fails, report the URL and do not substitute from memory.
G11. Never print, log, commit, or store secrets. Do not read `.env` files. Do not read or quote the owner's git configuration.
G12. Windows and PowerShell 5.1 syntax for all commands. Quote paths that contain spaces.
G13. Never commit, push, or publish without the owner's explicit approval.

## 6. Environment facts (from the setup audit on 2026-12-29; re-verify with the commands shown)

| Item | Value | Verify with |
|---|---|---|
| OS | Windows NT 10.0.26300.0 | `[System.Environment]::OSVersion` |
| Shell | PowerShell 5.1 | `$PSVersionTable.PSVersion` |
| Node / npm / npx | 26.13.1 / 11.20.0 / 11.20.0 | `node -v; npm -v` |
| Git | 2.56.1.windows.2 | `git --version` |
| Python | 3.14.10 | `python --version` |
| Project root | `c:\Users\ASUS\Desktop\deskhub` | `Get-Location` |
| Shell framework | Electron 45.2.3, Vite 8.3.6, electron-builder 26.18.1 | `package.json` |
| UI | React 19.3.1 and react-dom 19.3.1 | `package.json` |
| Styling | Plain CSS in `src/renderer/styles/*.css`, tokens in `tokens.css`. Tailwind is not installed. | `Get-ChildItem src\renderer\styles` |
| Storage | Atomic JSON stores (`src/main/json-store.js`), Electron `safeStorage` (`src/main/main.js`), SQLite via `node:sqlite` (`src/ai/gateway/db.js`) | open the files |
| Auth | Supabase Auth (`@supabase/supabase-js` 2.120.0), Google OAuth with PKCE (`src/main/oauth/sign-in-service.js`) | open the file |
| Tests | Vitest 5.1.0, Playwright 1.65.0 (can launch Electron via `_electron.launch`) | `package.json` |

Discover the real npm scripts, never guess them:
`(Get-Content .\package.json -Raw | ConvertFrom-Json).scripts | Format-List`

## 7. How these files were written (so future files match)

Research basis (verify each URL is reachable before citing it elsewhere):
- Exact commands with flags, and three-tier boundaries (Always / Ask first / Never): https://atlan.com/know/how-to-write-agents-md/ and https://gist.github.com/jerdaw/3917eab775d3e4bbcf37928101fbc3db
- Keep instructions the agent cannot infer from code; skip generic advice: https://docs.plannotator.ai/learn/ai-development/how-to-write-a-good-agents-md
- State goals, constraints, context, acceptance criteria, and explicit out-of-scope items; agents resolve ambiguity poorly: https://se-ml.github.io/agentic_patterns/02-specification-driven-dev/
- Split instructions by topic; keep any single file focused; link to detail: https://docs.qoder.com/cli/best-practices
- Separate persistent rules from task-specific prompts and plans: https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex

Conventions applied in every file: front matter; a decision table with status tags; numeric specifications; implementation notes tied to this stack; reference URLs; testable acceptance criteria; Always / Ask first / Never boundaries; verification steps; explicit out-of-scope list.

## 8. Standard completion report (every task ends with this)

1. Task and files changed (path, one line each).
2. Measured values: for each element, quote actual computed px, ms, hex, and contrast ratios next to the spec values.
3. Checks run: command, result summary.
4. Matrix covered: themes (light, dark), DPI (100%, 125%, 150%), window sizes, states.
5. Proposed values used: list with IDs.
6. Open decisions hit: list with IDs and the default used.
7. Defects found and not fixed.
8. Anything you could not verify, and why.
