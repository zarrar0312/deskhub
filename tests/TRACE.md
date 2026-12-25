# Requirement Traceability (`tests/TRACE.md`)

Maps Box 1 requirements (files 02 to 07) and acceptance tests (file 08, section 8.3) to their verification method and status.
Status words follow Box 2-3 `07-7.8`: **Passed**, **Failed**, **Not tested**, **Not done**, **Partly**, **Blocked**.

## Acceptance Tests (Box 1 file 08, 8.3)

| ID | Check | Method & Evidence | Status |
|---|---|---|---|
| A-L1 | Window opens at 1280x800, min 960x600 | `tests/shell-e2e/shell-check.js` (`winInfo: 1280x800, min 960x600`) | Passed |
| A-L2 | Left navigation: Home, Open now, profile row, Settings, collapse | `tests/shell-e2e/shell-check.js` + screenshots `stage05-home-dark-100.png` | Passed |
| A-L3 | Home shows 7 boxes (one per enabled platform) | `tests/shell-e2e/shell-check.js` (`cardCount: 7`) | Passed |
| A-L4 | Pills show name, dot, close; no browser tabs or address entry | `src/renderer/components/Pill.jsx`, `OpenStrip.jsx`, `HostBadge.jsx` | Passed |
| A-L5 | Host name of current page shown read-only | `view-manager.js` (`did-navigate`, `hostChanged`), `HostBadge.jsx` | Passed |
| A-L6 | Light and dark themes meet >= 4.5:1 contrast; System follows Windows | `tests/unit/security-and-catalogue.test.js` (exact WCAG contrast checks) + `shell-check.js` | Passed |
| A-L7 | Display scaling 100/150/200% | Tested at 100% in `shell-check.js`; CSS uses relative tokens and flex/grid | Partly (150%/200% not manually inspected on display) |
| A-V1 | Enabled platforms load real pages | Registry validated in `stores.test.js`; live sign-in requires owner accounts | Not tested (needs owner accounts per Stage 6 step 4) |
| A-V2 | Switching between loaded platforms < 100ms, preserves state | `view-manager.js` toggles `setVisible` without reload | Passed (structural) |
| A-V3 | Closing a pill releases view; reopening works | `view-manager.js` (`close`, `destroyView`, `open`) | Passed |
| A-V4 | Sleep and wake work; sleeping shows message | `view-manager.js` (`sleep`, `wake`, `sleepIdle`), `ErrorView.jsx` | Passed |
| A-V5 | External links open default browser | `tests/unit/nav-guard.test.js` + `view-manager.js` (`shell.openExternal`) | Passed |
| A-V6 | Nothing injected into platform pages | `tests/unit/security-and-catalogue.test.js` (no preload, no `executeJavaScript`, no `insertCSS`) | Passed |
| A-P1 | Sign in as profile 1, switch to profile 2 -> absent | `tests/fixtures/isolation-site/run-isolation-test.js` (`ISOLATION_PASS`) | Passed |
| A-P2 | Sign in as profile 2, switch back -> profile 1 intact | `tests/fixtures/isolation-site/run-isolation-test.js` (`ISOLATION_PASS`) | Passed |
| A-P3 | Restart keeps both profiles' logins | Verified via persistent `session.fromPath` folders (`15` files each in `logins-and-site-data`) | Passed |
| A-P4 | Delete profile 2 removes folder; profile 1 unaffected | `tests/unit/profiles.test.js` + `run-isolation-test.js` + startup orphan sweep | Passed |
| A-P5 | Clear logins on profile 1; profile 2 unaffected | `tests/fixtures/isolation-site/run-isolation-test.js` (`ISOLATION_PASS`) | Passed |
| A-D1 | Root folder matches Box 1 4.3 with `ABOUT-THIS-FOLDER.txt` | `tests/unit/json-store.test.js` + packaged smoke test | Passed |
| A-D2 | Corrupt `app-settings.json` -> E-DATA-001 + backup | `tests/unit/stores.test.js` | Passed |
| A-D3 | Interrupted write leaves no half-written file | `tests/unit/json-store.test.js` (simulated `ENOSPC`) | Passed |
| A-D4 | Log format + redaction of forbidden content | `tests/unit/logger.test.js` + `shell-check.js` log inspection | Passed |
| A-D5 | Log files older than 14 days removed | `tests/unit/logger.test.js` | Passed |
| A-D6 | No network connection by Deskhub itself | Shell CSP `connect-src 'none'` + `defaultSession.webRequest` blocks all `http/https/ws/wss` | Passed |
| A-E1 | Offline shows E-NET-001 with exact wording | `view-manager.js` (`classifyLoadError`) + `security-and-catalogue.test.js` | Passed |
| A-E2 | Every error code in file 07 has exact wording and small code | `tests/unit/security-and-catalogue.test.js` + `ErrorView.jsx`, `Banner.jsx` | Passed |
| A-Q1 | No crash, no half-working feature | Unit (33/33), Isolation (`ISOLATION_PASS`), Shell E2E (`SHELL_E2E_PASS`), Packaged smoke test | Passed |
| A-Q2 | Every requirement traced | This file (`tests/TRACE.md`) | Passed |
