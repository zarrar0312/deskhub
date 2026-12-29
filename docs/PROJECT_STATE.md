# Project State — DeskHub

Updated: 2026-12-29 (Phase 1 T0–T9 Complete)

## Stack
- OS / Shell: Windows NT 10.0.26300, PowerShell 5.1, portable Node v26.13.0 (`scripts/env.cmd`), npm 11.20.0
- App: Electron 45.2.3, React 19.3.1, Vite 8.3.6, electron-builder 26.18.1, plain CSS (`src/renderer/styles/*.css`)
- New Phase 1 dependencies (exact pinned): `@fontsource-variable/inter@6.0.1` (`SIL OFL-1.1`), `@phosphor-icons/react@2.1.10` (`MIT`)
- Auth: `@supabase/supabase-js` 2.120.0, Google OAuth PKCE (`src/main/oauth/sign-in-service.js` — untouched, already sends `prompt: 'select_account'`)
- Storage: atomic JSON (`src/main/json-store.js`), AES-256-GCM envelope + Electron `safeStorage` (`src/main/crypto-envelope.js`, `src/main/session-vault.js`), `node:sqlite` (`src/ai/gateway/db.js`, SEC-05 left unencrypted per spec)
- Tests: Vitest 5.1.0 (37 files, 159 tests), Playwright 1.65.0 (`scripts/qa-phase1.mjs`)

## Phase 1 Summary
- **T0–T1:** 21 spec files copied verbatim to `docs/spec/`; baseline recorded; contrast check built (`scripts/contrast-check.mjs`), adjusted light `--text-muted` `#737373` → `#6E6E6E` (30/30 pairs pass).
- **T2 (Foundation):** Additive spec tokens + `[data-p1]` scope in `tokens.css`; Inter Variable font bundled offline; `theme:get`/`theme:set` IPC synced with `nativeTheme.themeSource` & `BrowserWindow.setBackgroundColor`; pre-paint `public/theme-init.js` + `--deskhub-theme=` preload arg (zero white flash on dark relaunch).
- **T3 (Icons):** `<IconContext.Provider value={{ size: 20, weight: 'regular' }}>` in `main.jsx`; comparison sheet generated in `docs/qa/icon-weights/` at 100/125/150%.
- **T4 (Top Bar Shell):** `IconButton`, `NotificationButton` (duotone Bell + 6×6 dot), `RefreshButton` (700ms spin + `aria-busy`); exact 60px bar, 32×32 buttons, 8px gaps, 16px right pad, 0.00px midline alignment, no tooltips.
- **T5 (Notifications):** Offline-first `notifications-service.js` (validation, merge preserving local `readAt`, expiry, cap 100, ETag, 10s timeout + backoff, silent failure, semver) + centered `NotificationPanel.jsx` (`clamp(400px,40vw,640px)`, 12px radius, 64px header, 56px footer, hover-revealed carousel, `inert` backdrop, focus trap/return).
- **T6 (Profile Pill):** Reserved-width `ProfilePill.jsx` (`min(textW+52, 220)`), 0px neighbor shift, 80/150ms hover intent, seamless marquee (`>168px`, 40px/s), reduced-motion stop.
- **T7 (Profile Dropdown):** `ProfileDropdown.jsx` (`360×341px`, 8px below bar, 0px right align, 112px snap list with 2 full 56px rows & hover scrollbar, text-only Light/Dark radiogroup, inactive `aria-disabled` Profile button, equal `159×32` Log out & Add account).
- **T8 (Accounts Backend):** `crypto-envelope.js` (AES-256-GCM + `safeStorage` fail-closed), `session-vault.js` (multi-account encrypted vault, `signOut({ scope: 'local' })`, email masking, 5MB/magic-byte/256×256 PNG avatar pipeline).
- **T9 (QA Sweep):** Fixed 3 real defects found during live Electron QA (`topGap` anchored to strip bottom instead of pill bottom, `.p1-carousel-arrow:disabled` opacity specificity, and `.strip.strip-home[data-p1]` `z-index` covering `PrecisionSearchBar`).

## Electron Hardening Table (14 §5)
| Check | Status | Location |
|---|---|---|
| `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` | PASS | `src/main/view-options.js:5-48` |
| Minimal `contextBridge` API (no `ipcRenderer`, no raw `fs`) | PASS | `src/preload/preload.js:18-220` |
| `ipcMain.handle` checks `event.sender === ctx.shellContents()` + `senderFrame.url` | PASS | `src/main/ipc-handlers.js:24-40` |
| `setWindowOpenHandler` denies by default; external links HTTPS-only | PASS | `src/main/main.js:104`, `ipc-handlers.js:126-133` |
| `will-navigate` blocked on shellView | PASS | `src/main/main.js:103` |
| CSP blocks inline scripts & `eval` (theme init uses external `public/theme-init.js`) | PASS | `src/renderer/index.html:5` |
| `session.setPermissionRequestHandler` denies by default (mic-only opt-in) | PASS | `src/main/session-manager.js:34-46` |
| Remote platform views isolated with no preload | PASS | `src/main/view-manager.js:352`, `view-options.js:15-23` |
| Multi-account session tokens encrypted at rest (AES-256-GCM + `safeStorage`) | PASS (new vault) | `src/main/crypto-envelope.js`, `src/main/session-vault.js` |
| Legacy `supabase-auth.json` plaintext storage (existing auth untouched per rule) | NOTED (follow-up) | `src/main/oauth/supabase-client.js:47` |
| SQLite AI database encryption (SEC-05) | DEFERRED (owner default) | `src/ai/gateway/db.js` |

## Current Status
- Done: T0, T1, T2, T3, T4, T5, T6, T7, T8, T9
- Blockers: None (see `docs/BLOCKERS.md`)
- Git: No commits/pushes made (per autonomous run hard prohibition)
- Pre-existing dirty files untouched: `docs/ai/evidence/page4-local-ai.png`, `docs/ai/evidence/page4-work-studio.png`
