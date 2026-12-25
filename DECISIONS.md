# Decisions Log

Records every choice made where Box 1 / Box 2-3 were silent, every **OVERRIDE**, and lessons learned.

## Decisions

### 2026-11-21 — Node.js LTS Version Choice
- **Question:** Which Node.js LTS zip to download (`01-5.2`)?
- **Options:** `v26.13.1` (released 2026-11-10, 11 days old) or `v26.13.0` (released 2026-10-28, 24 days old).
- **Choice:** `v26.13.0` (win-x64).
- **Reason:** Matches the 14-day minimum release age rule (`R-DEP-04`) while staying on the active LTS line.

### 2026-11-21 — Packaging Config Location
- **Question:** Put `electron-builder` config in `package.json` under `build` or in `electron-builder.yml` (`04-4.2`)?
- **Choice:** Inside `package.json` under `build`.
- **Reason:** Fewer top-level config files to maintain; single source of truth alongside `version` and `productName`.

### 2026-11-21 — Overlay Layer Fallback for Dialogs, Menus, and Toasts
- **Question:** Use a second transparent `WebContentsView` overlay or the documented fallback (`02-3.4`)?
- **Choice:** Documented fallback — when a dialog or menu is open, the active platform view is temporarily hidden (`views.setSuppressed(true)`); when a platform view is active, toasts render in the top strip.
- **Reason:** Completely avoids native z-order and click-through quirks on Windows across display scaling levels while keeping dialogs, menus, and toasts 100% visible and keyboard-accessible.

### 2026-11-21 — Packaging Without Windows Developer Mode (`signAndEditExecutable: false`)
- **Question:** Windows Developer Mode is turned off on this laptop, which causes `electron-builder`'s `winCodeSign` helper archive to fail on macOS symlink entries (`04-4.3.4`).
- **Choice:** Set `win.signAndEditExecutable: false` (handling order step 1 in `04-4.3.4`).
- **Reason:** Lets the NSIS installer and portable `.exe` build cleanly without requiring administrator rights or changing Windows system settings. Trade-off: the executable's embedded Windows Explorer icon resource may use the default Electron icon, while the NSIS installer and running window taskbar/titlebar use `assets/icon.ico`. Can be switched to `true` once Developer Mode is enabled.

### 2026-11-21 — Bundled App Icon
- **Question:** How to provide `assets/icon.ico` without adding third-party image libraries?
- **Choice:** Generated a minimal monochrome multi-size ICO (16, 32, 48, 64, 128, 256 px) using Deskhub's dark tokens (`#0E0E10`, `#3A3A40`, `#EDEDEF`) and a geometric `D` letterform.
- **Reason:** Matches Box 1 design philosophy (black and white first, minimal, zero extra dependencies).

## OVERRIDE Entries

### OVERRIDE-01 — OneDrive Documents Safety Fallback (`02-2.9`)
- **What changed:** If the Windows `Documents` folder path contains `OneDrive`, Deskhub stores its data in `%LOCALAPPDATA%\Deskhub\` instead of `Documents\Deskhub\`, logs a WARN, and shows a note in Settings > About.
- **Reason:** OneDrive sync locks and corrupts Chromium SQLite session databases. (Note: on this laptop `Documents` is `C:\Users\ASUS\Documents`, not OneDrive, so `Documents\Deskhub\` is used normally.)

### OVERRIDE-02 — Internal App Data Subfolder (`02-2.4.3`)
- **What changed:** Added `<root>\app-internal\` with an `ABOUT-THIS-FOLDER.txt` so Electron's `userData` caches stay inside Deskhub's single root folder instead of `%APPDATA%`.
- **Reason:** Keeps 100% of Deskhub's files in one visible folder (Box 1 4.2.2).

## Lessons Learned (`06-6.7`)

- **Isolation test script & `window-all-closed`:** In a headless Electron test that destroys temporary `BrowserWindow`s between checks, register `app.on('window-all-closed', (e) => e.preventDefault())`, otherwise Electron begins quitting after the first window closes and subsequent `loadURL` calls fail with `ERR_FAILED (-2)`.
- **Vitest structural grep on comments:** When checking `src/` for forbidden calls (`executeJavaScript`, `insertCSS`), strip `//` comments first so rule-citation comments do not trigger false positives.
