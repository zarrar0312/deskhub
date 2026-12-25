# Deskhub Build Log

Running record of every stage, download, command, test, and packaging result (Box 2-3 file 07, 7.6).

## 2026-11-21 04:44 | Stage 0 | Pre-flight and orientation
Action: Read all 9 Box 1 files and 10 Box 2-3 files; verified laptop state and created target project folder layout.
Result: ok — Windows 11 Home Single Language (10.0.26200, 64-bit), 228.3 GB free on C:, Git 2.56.1 (unused per R-ENV-06), Python 3.14.10 (unused per R-ENV-07), no global Node.js, Documents at `C:\Users\ASUS\Documents` (not OneDrive), Developer Mode off.
Evidence: `docs\box1\`, `docs\box2-3\`.

## 2026-11-21 04:45 | Stage 1 | Local toolchain (portable Node.js)
Action: Downloaded Node.js `v26.13.0` win-x64 zip (41,157,375 bytes) and `SHASUMS256.txt` from `https://nodejs.org/dist/v26.13.0/`. Verified SHA-256 `dcc60d59a0746999f99064a01c020445d54d84228c691cdbf25b49ac3b59150a`. Extracted to `tools\node\`. Created `scripts\env.cmd` and `.npmrc`.
Command: `scripts\env.cmd && npm config get cache && npm config get prefix && where node`
Result: ok — Node `v26.13.0`, npm `11.20.0`, cache inside `<PROJECT>\.cache\npm`, `where node` points only to `<PROJECT>\tools\node\node.exe`.
Evidence: `tools\downloads\node-v26.13.0-win-x64.zip`, `tools\downloads\SHASUMS256.txt`, `scripts\env.cmd`, `.npmrc`.

## 2026-11-21 04:47 | Stage 2 | Project skeleton and pinned dependencies
Action: Pinned exact versions in `package.json` (`react@19.3.1`, `react-dom@19.3.1`, `electron@45.2.3`, `vite@8.3.6`, `@vitejs/plugin-react@6.2.1`, `vitest@5.1.0`, `@playwright/test@1.65.0`, `electron-builder@26.18.1`). Ran `npm install` and Electron binary download into `.cache\electron\`. Ran `npm audit`.
Command: `scripts\env.cmd && npm install && npm audit`
Result: ok — 321 packages installed; `npm audit` reported 6 moderate severity issues in `minimatch` inside `electron-builder` (dev-only, not shipped); 0 runtime vulnerabilities.
Evidence: `package.json`, `package-lock.json`, `DEPENDENCIES.md`, `.cache\temp\install.txt`.

## 2026-11-21 04:53 | Stages 3, 5, 6, 7 | Main process, preload bridge, and React shell
Action: Built all main-process modules (`app-paths.js`, `json-store.js`, `logger.js`, `settings-store.js`, `platform-registry.js`, `profile-manager.js`, `session-manager.js`, `nav-guard.js`, `view-options.js`, `view-manager.js`, `shortcuts.js`, `window-state.js`, `data-maintenance.js`, `ipc-handlers.js`, `main.js`), `src\preload\preload.js`, `src\shared\constants.js`, `src\shared\error-catalogue.js`, and the complete React shell in `src\renderer\`. Built renderer with Vite.
Command: `scripts\env.cmd && npm run build:renderer`
Result: ok — built in 131ms (`dist/index.html`, CSS 16.43 kB, JS 267.52 kB, zero source maps).

## 2026-11-21 05:03 | Stage 3 & 8 | Unit and structural test suite
Action: Wrote 6 Vitest suites covering atomic JSON writes, root folder tree, log format/redaction/retention, settings repair/schema checks, platform registry validation, profile limits/repair, navigation guard hostile URLs, security options (R-SEC-01, R-SCOPE-03), preload channel parity, error catalogue wording, shortcuts, window state, and WCAG 4.5:1 theme contrast.
Command: `scripts\test.cmd`
Result: ok — 6 test files passed, 33 of 33 tests passed in 295ms.
Evidence: `tests\unit\`, `.cache\temp\test-output.txt`.

## 2026-11-21 05:05 | Stage 4 | Profiles and session isolation proof
Action: Built local `127.0.0.1` isolation test site and ran Electron isolation test verifying A-P1, A-P2, A-P4, A-P5 against real `session.fromPath` folders.
Command: `scripts\env.cmd && node_modules\.bin\electron.cmd tests\fixtures\isolation-site\run-isolation-test.js`
Result: ok — `ISOLATION_PASS`: Profile 1 saved `val_r2p48rxy`, Profile 2 saw `null` (A-P1), Profile 2 saved `val_l224cebu`, Profile 1 retained `val_r2p48rxy` (A-P2), clearing Profile 1 wiped only Profile 1 (A-P5), each profile stored 15 session files inside its own `logins-and-site-data` folder.
Evidence: `tests\fixtures\isolation-site\run-isolation-test.js`.

## 2026-11-21 05:06 | Stage 5 & 8 | Playwright Shell E2E test and screenshots
Action: Ran Playwright Electron shell test against Deskhub's own shell window (never platform pages). Verified 1280x800 default size, 960x600 minimum size, window title `Deskhub`, 7 platform cards, sidebar collapse/expand, Light/Dark theme switch + persistence, clean log, and zero occurrences of `Router`.
Command: `scripts\env.cmd && node tests\shell-e2e\shell-check.js`
Result: ok — `SHELL_E2E_PASS` (`cardCount: 7`, `themeAttr: light`, `logLines: 9`).
Evidence: `tests\screenshots\stage05-home-dark-100.png`, `stage05-home-light-100.png`, `stage05-settings-dark-100.png`.

## 2026-11-21 05:11 | Stage 9 | Windows 11 packaging (NSIS installer and portable .exe)
Action: Generated monochrome multi-size `assets\icon.ico` (16 to 256 px, 3,957 bytes). Configured `electron-builder` in `package.json` (`appId: com.deskhub.app`, `nsis` per-user non-oneClick installer + `portable` x64, `deleteAppDataOnUninstall: false`, `signAndEditExecutable: false`). Built via `scripts\build-exe.cmd`.
Command: `scripts\build-exe.cmd`
Result: ok — produced `release\Deskhub-Setup-0.1.0.exe` (121,966,423 bytes) and `release\Deskhub-Portable-0.1.0.exe` (110,661,960 bytes). Inspected `app.asar`: contains only `node_modules`, `assets`, `dist`, `package.json`, `src` (`HAS_FORBIDDEN: false`).
Evidence: `release\`, `.cache\temp\build-exe.txt`.

## 2026-11-21 05:13 | Stage 10 | Packaged app smoke test, checkpoint, and cleanliness check
Action: Launched packaged `release\win-unpacked\Deskhub.exe`; verified it created `C:\Users\ASUS\Documents\Deskhub\` with all subfolders, `ABOUT-THIS-FOLDER.txt`, default settings, `profile-1-me`, and clean log (`app.start`, `profile.select`, `session.activate`). Created `checkpoints\stage-10-handover.zip` (322,677 bytes). Verified no `.git` folder and no global Node.js on PATH.
Result: ok.
Evidence: `C:\Users\ASUS\Documents\Deskhub\logs\2026-11-21.log`, `checkpoints\stage-10-handover.zip`, `tests\TRACE.md`.
