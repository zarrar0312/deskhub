# Task Ledger — DeskHub Phase 1 Redesign

| Task | Description | Status | Cycles | Evidence | Notes |
|---|---|---|---|---|---|
| T0 | Discovery (no edits) | DONE | 1 | `docs/PROJECT_STATE.md`; 21 spec files in `docs/spec/` | Complete T0 baseline & Electron hardening table recorded |
| T1 | Palette proposal & contrast math | DONE | 1 | `scripts/contrast-check.mjs` (30/30 pass after `#737373` -> `#6E6E6E`) | Logged `C-07-ADJ` in `docs/DECISIONS.md` |
| T2 | Foundation: tokens, Inter variable font, theme mechanism | DONE | 1 | `tokens.css`, `base.css`, `main.jsx`, `public/theme-init.js`, `preload.js`, `ipc-handlers.js`, `main.js`, `THIRD_PARTY_LICENSES.md`; `docs/qa/T2/dark-relaunch-0ms.png`, `dark-relaunch-200ms.png` | Inter Variable bundled locally; zero white flash on dark relaunch; `theme:get`/`theme:set` validated |
| T3 | Icons & weight comparison sheet | DONE | 1 | `docs/qa/icon-weights/index.html`, `icons-data.js`, `sheet-100.png`, `sheet-125.png`, `sheet-150.png`; `IconContext.Provider` regular 20px | Generated directly from installed `@phosphor-icons/react@2.1.10` |
| T4 | Top bar shell | DONE | 2 | `IconButton.jsx`, `NotificationButton.jsx`, `RefreshButton.jsx`, `OpenStrip.jsx`; `docs/qa/T4/*.png` | Height `60px`, buttons `32x32`, midline `0px` diff, `8px` gap, `16px` right edge, no tooltips, search bar layering preserved |
| T5 | Notification panel & data layer | DONE | 2 | `notifications-service.js`, `NotificationPanel.jsx`; `docs/qa/T5/*.png`; Vitest + Playwright PASS | Modal centered (`0px` diff), `547/640/400px` clamp, arrows hidden `opacity:0` at rest, 120 capped at 100 (`99+`), XSS literal text |
| T6 | Profile pill | DONE | 1 | `ProfilePill.jsx`; `docs/qa/T6/*.png` | Reserved width `min(textW+52, 220)`, `0px` neighbor shift, `Mansoor` static (`107px`), 60-char marquee (`220px`), reduced motion stops marquee |
| T7 | Profile dropdown (UI) | DONE | 2 | `ProfileDropdown.jsx`, `ProfileMenu.jsx`; `docs/qa/T7/*.png` | `360x341px`, `8px` top gap below bar, `0px` right align, `112px` snap list (`56px` for 1 acct), text-only Theme radio, inactive Profile, `159x32` equal buttons |
| T8 | Accounts backend | DONE | 1 | `crypto-envelope.js`, `session-vault.js`, `ipc-handlers.js`, `main.js`; Vitest round-trip/tamper/fail-closed PASS | AES-256-GCM + `safeStorage`, `prompt=select_account` already present, `profile:chooseAvatar` magic-byte/5MB/256px PNG; live account switch `136ms` |
| T9 | Final QA sweep | DONE | 2 | `tests/unit/phase1-top-bar.test.js` (10/10), full Vitest (37 files, 159 tests), `scripts/qa-phase1.mjs` (41/41), `npm run build:renderer`, `npm audit --omit=dev` | Zero console/page errors; pre-existing audit findings documented honestly |
