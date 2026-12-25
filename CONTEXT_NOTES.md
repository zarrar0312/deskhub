# Context Notes (`CONTEXT_NOTES.md`)

## Current goal
Complete every line of `remaining-checklist.md` in order (Sections 1..17), verifying every `[B]` item with concrete evidence (Vitest unit/integration tests + Playwright Electron E2E + screenshots), and replacing the custom Canvas/text editor with the owner's chosen open-source libraries (**D1 Tiptap**, **D2 Filerobot Image Editor**, **D3 Clipkit + FFmpeg wrapper**).

## Done and confirmed
- `[confirmed by owner test]` Window opens with Tool box, Tool explorer, Settings, Google sign-in modal, and light theme layout (verified in owner's earlier screenshots).
- `[inferred]` 38 unit/security tests pass (`scripts\test.cmd`), though unit tests alone do NOT prove on-screen behavior (Checklist Section 1).

## In progress
- **First Actions + Section 1 (Re-verify 13 claimed items via real Playwright Electron E2E)** and **Section 2 (Bug Clusters C, B, A, D, E)**.

## Decisions and reasons
- `[stated by owner]` **D1:** Text editor = Tiptap (MIT extensions only).
- `[stated by owner]` **D2:** Image editor = Filerobot Image Editor only. Custom Canvas image editor must be removed completely.
- `[stated by owner]` **D3:** Video editor = Clipkit base + FFmpeg trimming behind one wrapper module.
- `[stated by owner]` **D4:** Any tool with a proven library is used, not built from scratch.
- `[stated by owner]` **D5:** Strict no readable email, no account.
- `[stated by owner]` **D6:** Sentry, PostHog, Supabase are dev-only, never shipped.
- `[stated by owner]` **D7:** Long press on Library/Downloads item opens preview with an Editor option.
- `[stated by owner]` **D8:** Library is one page with two tabs: Captures and Downloads.
- `[stated by owner]` **D9:** Max horizontal panes = 4, then horizontal scroll bar.
- `[stated by owner]` **D10:** Captures and downloads kept until user deletes them.
- `[stated by owner]` **D11:** Deleting an account keeps its captures, labelled "account removed".
- `[stated by owner]` **D12:** Context mover = Capture feature in `content-carrier.md`.
- `[stated by owner]` **Defaults Q1–Q12 in force:**
  - **Q1 (Shell decision):** **Electron 45.2.3** (`WebContentsView` + `session.fromPath` container isolation). Chosen because it is already built and verified in the repo (`package.json`, `src/main/view-manager.js`, `src/main/session-manager.js`), provides per-account isolated Chromium sessions (`session.fromPath`), `will-download` session hooks, `printToPDF`, and full control over window chrome and modal layering without rewriting the main process to WebView2.
  - **Q2:** No "email unknown" account (`D5`).
  - **Q3:** Library has two tabs (`Captures`, `Downloads`) (`D8`).
  - **Q4:** Long press opens preview then editor (`D7`).
  - **Q5:** Keep captures and downloads until deleted (`D10`).
  - **Q6:** Max horizontal panes = 4, then scroll (`D9`).
  - **Q7:** Sentry/PostHog/Supabase dev-only with fake data if owner asks (`D6`).
  - **Q8:** Middle button = drag-to-scroll.
  - **Q9:** Long chats split into parts: decide after testing.
  - **Q10:** Account removed keeps captures labelled `"account removed"` (`D11`).
  - **Q11:** Temporary rename: no marker.
  - **Q12:** Video viewer 70–80% box (note if cramped).
- **Checklist counts:** `remaining-checklist.md` has **148** `[ ]` checklist items (including 13 Section 1 re-verify items, 18 Section 2 bugs, Sections 3–13, Section 14 deferred, Sections 16–17). `Desk_Hub_V1_Feature_Checklist.md` was **not found** on disk (`c:\Users\ASUS\Desktop\deskhub`, `c:\Users\ASUS\Downloads`, or `c:\Users\ASUS\Documents\desk-hub`).

## Audit (P0 — Codebase Paths & Installed Ecosystem)
- **Account-write paths:**
  - `src\main\account-manager.js` → `createAccount({ email, nickname, loginEvidence, containerId })` (active single-writer), `load()` (quarantines invalid records and migrates legacy `profiles.json`).
  - `src\main\ipc-handlers.js` → `profiles:loginGoogle` opens Google login `BrowserWindow`, extracts email from Gmail/MyAccount title with `SID` cookie, calls `ctx.accounts.createAccount(...)`.
  - Legacy `src\main\profile-manager.js` still exists in `src\main\` and `tests\unit\profiles.test.js` (to be audited/cleaned so no second write path remains).
- **State storage locations:**
  - `src\renderer\state\reducer.js` + `AppContext.jsx` (main store: `open`, `panes`, `activePaneId`, `splitDirection`, `undoStack`, `redoStack`, `hiddenFolders`, `platforms`, `profiles`, `settings`, `firstLaunchOpen`, `dialog`, `menu`).
  - Local component state still exists in `PlatformScreen.jsx` (`weights`, `plusPaneId`, `plusAccountTarget`, `panelOpen`, `closedFolders`), `HomeGrid.jsx` (`pickedPlatform`), `Home.jsx` (`addingUrl`), `Library.jsx` (`items`, `preview`, `downloadBox`, `editor`).
- **Embedded view bounds:**
  - `src\renderer\screens\PlatformScreen.jsx` (`sendLayout` via `ResizeObserver`, `scroll`, `resize`, batched with `requestAnimationFrame`) → IPC `views:setLayout` → `src\main\view-manager.js` (`applyVisibility()`).
- **Installed skills (`C:\Users\ASUS\.gemini\config\skills`):** 49 skill folders including `superpowers` (15), `addyosmani/agent-skills` (13), `vercel-labs/agent-skills` (9), `systematic-debugging`, `test-driven-development`, `frontend-ui-engineering`, `verification-before-completion`, etc.
- **Installed UI/npm libraries (`package.json`):** `react@19.3.1`, `react-dom@19.3.1`, `electron@45.2.3`, `vite@8.3.6`, `vitest@5.1.0`, `@playwright/test@1.65.0`, `electron-builder@26.18.1`.
- **Missing external tools noted:** `Context7` MCP and `Linear` MCP are not configured in this environment; library docs/licences will be verified from official npm/GitHub sources via `firecrawl_scrape` / `search_web`, and issues tracked directly against `remaining-checklist.md`.

## Ruled out
- Custom Canvas image editor (`D2` — owner rejected, must be removed completely).
- Typed email/credential `<input>` fields anywhere in Desk Hub (`FB-04`, `3.4`).
- Audio editor, TTS, Audio download type, V2/V3, cloud sync (`Section 14`).

## Open questions
- Owner confirmation pending on `Desk_Hub_V1_Feature_Checklist.md` (not present on disk) and whether `Q1–Q12` defaults should change.

## Files touched
- `CONTEXT_NOTES.md`, `confirmed_working.md`, `THIRD_PARTY_LICENSES.md`, `docs/remaining-checklist.md`.

## Next step
Execute Section 1 Playwright verification against the real Electron app and immediately fix any failing checks in Cluster C → B → A → D → E.

---

## FB-17 and E-20 (2026-12-08)

### Phase 0 & 1 Diagnosis Note (400 `legacy/consent`)
- **Failure paths audited:**
  1. **S1 (Desk Hub sign-in, `src/main/ipc-handlers.js` `profiles:loginGoogle`):** Previously opened an embedded `BrowserWindow` loading `https://accounts.google.com/ServiceLogin?continue=https://mail.google.com/` and scraped `SID` cookies / window title (`@`) — **no** OAuth 2.0 Loopback flow (`https://accounts.google.com/o/oauth2/v2/auth`) or PKCE or verified ID token check existed yet.
  2. **S2 (Chat pane "Continue with Google" popup, `src/main/view-manager.js` + `src/main/platform-registry.js` + `src/main/nav-guard.js`):** Previously `GOOGLE_SIGN_IN` only listed `['accounts.google.com']`, Gemini had `authHosts: []` with `google.com` in `allowedHosts`, `nav-guard.js` checked `allowedHosts` before `authHosts` (causing Gemini's Google auth popup to evaluate as `'stay'` instead of `'auth-window'`), and secondary child popup redirects to `accounts.youtube.com` / `gds.google.com` / `myaccount.google.com` could return `'external'` and get diverted to the OS default browser via `shell.openExternal`, severing the `window.opener` channel (`Candidate B`, producing 400 malformed `signin/oauth/legacy/consent`).
- **Fixes implemented:**
  - Built full **OAuth 2.0 Desktop Loopback flow (Method A)** (`src/main/oauth/pkce.js`, `auth-url.js`, `open-external.js`, `google-config.js`, `loopback-server.js`, `token-exchange.js`, `id-token.js`, `sign-in-service.js`) using RFC 7636 S256 PKCE, `http://127.0.0.1:<port>/callback`, constant-time `state` & `nonce` verification, and single-writer `accounts.createAccount({ email, loginEvidence, containerId })`.
  - Built **Method B (Built-in backup)** in `sign-in-service.js` using a temporary non-persistent session (`nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, no preload, honest UA — zero spoofing), automatic embedded-block detection (`4xx` / `disallowed_useragent` / `/signin/rejected`), and calm fallback (`login.builtinBlocked`) offering Method A.
  - Built unified `SignInModal.jsx` (30–40% overlay, `X`/`Esc` only, zero `<input>`) for First Launch (`+ Continue as Guest`), Account Picker (`HomeGrid.jsx`, `PlatformScreen.jsx`), and Manage Accounts (`AccountsSettings.jsx`), plus Waiting Box (`Signing in`) and `Settings > General > Default sign-in method`.
  - Fixed S2/S3 pane popups (`E-24`) in `nav-guard.js`, `platform-registry.js`, `view-options.js`, and `view-manager.js`: keeps identity popups inside a modal child window sharing the exact pane session container (`opener` intact), never spoofing UA or injecting scripts, and emits calm `login.paneBlocked` when Google blocks an embedded pane.
  - Added single wrapper `src/main/oauth/open-external.js` used across all `shell.openExternal` paths with scheme/host allowlist and debug-only redacted query logs.
- **Verified docs & ID token note (2026-12-08):** Re-checked Google OAuth 2.0 Desktop docs (`OAuth2InstalledApp`) & Google Auth Platform Testing limits (100-user Testing cap for External apps; Desktop OAuth client issues `client_secret` which Google expects at `/token`). No third-party JWT library was added; ID token is fetched directly from `https://oauth2.googleapis.com/token` over TLS with PKCE + nonce verification per `prompt-login-fix.md` §9.7.
- **S1 Desktop OAuth Client Status (Stop Condition `R6` for real Google only):** No Google Cloud Desktop `client_id` / `client_secret` exists yet in `settings/google-oauth.json` or environment variables; missing config calmly reports `login.notConfigured`. Full OAuth loopback & built-in flows passed against a local fake Google OAuth server (`LG-U01..U07`, `LG-L01..L10`, `LG-I01..I07`, `LG-E01..E07`). Owner Phase 2 Google Cloud Console steps are included in the report.

---

## E-21, E-22, E-23, E-25 Shortcuts Audit & Conflict Research (2026-12-08)

### Existing Shortcuts Baseline Table (Before & After Preserved `KS-R01`)
| Keys | Action | Scope | Source File & Function |
|---|---|---|---|
| `Ctrl+1..9` | Switch to Nth open chat | App-wide | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab in active split (`T1`/`T2`) | Workspace | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+W` | Close current chat | Workspace | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+R` / `F5` | Reload current chat | Workspace | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+H` | Go to Tool box | App-wide | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+,` | Open Settings | App-wide | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+B` | Collapse / expand sidebar | App-wide | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+Shift+P` | Open account menu | App-wide | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo workspace changes | Workspace | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Zoom in / out / reset | Workspace | `src/shared/shortcut-registry.js`, `src/main/shortcuts.js`, `src/renderer/App.jsx` |
| `F11` | Toggle full screen | App-wide | `src/shared/shortcut-registry.js`, `src/main/main.js` |
| `Esc` | Close active dialog/overlay | Box-open | `src/shared/shortcut-registry.js`, overlays & `Dialog.jsx` |
| `Ctrl+S` | Save in open editor | Editor-open | `src/renderer/components/editors/*.jsx` |
| `Alt+Left` | Go back inside embedded web page | Workspace (pass-through) | Native Chromium view navigation (`passThrough: true` in registry) |

### Added Shortcuts (`E-21`, `E-22`)
- `N1` `Ctrl+Alt+Right` / `N2` `Ctrl+Alt+Left` / `N3` `Ctrl+Alt+Up` / `N4` `Ctrl+Alt+Down` (Move focus between splits, allowRepeat=true)
- `R1` `Ctrl+Alt+Backspace` [Proposed] / `R2` `Ctrl+Shift+Backspace` [Proposed] (Toggle previous split / previous tab via MRU in `active-tracker.js`, allowRepeat=false)
- `C1` `Ctrl+Shift+T` (Reopen last closed chat up to 20 RAM records, allowRepeat=false, synced with `Ctrl+Z`)

### Conflict Research (2026-12-08)
- **Windows 11 / Intel Graphics / ASUS Vivobook:** Modern Intel Graphics drivers disable `Ctrl+Alt+Arrow` screen rotation hotkeys by default on Windows 11 (`Intel Graphics Command Center > System > Enable System Hotkeys`). `Ctrl+Alt+Backspace` and `Ctrl+Shift+Backspace` are NOT reserved by Windows (unlike `Ctrl+Alt+Tab` which IS reserved by Windows Task Switcher and strictly avoided). Fallback set `Alt+Shift+Arrow` documented if any Intel/ASUS utility intercepts `Ctrl+Alt+Arrow` on the owner's laptop.
- **Platforms (ChatGPT, Claude, Gemini, DeepSeek, Grok, Perplexity, Kimi):** ChatGPT uses `Ctrl+Shift+O` (New Chat) and `Ctrl+K` (Search), Gemini uses `Ctrl+Shift+O` (New Chat). None of the 7 platforms reserve `Ctrl+Shift+T`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+Alt+Arrow`, `Ctrl+Alt+Backspace`, or `Ctrl+Shift+Backspace` (those remain browser/app-level shortcuts).
- **In-app Editors (Tiptap, Filerobot, ClipKit):** Only bind `Ctrl+Z`/`Ctrl+Y`/`Ctrl+S`/`Esc` when editor modal is open (`scope: editor-open`). Do not use `Ctrl+Shift+T` or `Ctrl+Alt+Arrow`.
