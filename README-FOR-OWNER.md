# Deskhub — Guide for the Owner

Deskhub is one calm Windows 11 desktop window for your AI platforms. You choose a platform, use its real official page inside the window, and switch when you want. Deskhub has no server, no account, no tracking, and never reads or alters platform pages.

## 1. How to Install and Run

Inside `release\` you have two Windows 11 `.exe` files:

- **`Deskhub-Setup-0.1.0.exe`** — Standard Windows installer. Installs for your Windows user only (no administrator prompt needed), lets you choose the install folder, and creates Desktop and Start Menu shortcuts.
- **`Deskhub-Portable-0.1.0.exe`** — Single-file portable copy. Double-click to run without installing.

**First-run Windows notice:** Because this personal build is not code-signed with a paid certificate, Windows SmartScreen may show *"Windows protected your PC"*. Click **More info**, then **Run anyway**.

## 2. Where Your Data Lives (and How to Delete It)

Everything Deskhub stores lives in **one folder**:

- **Installed / Portable app:** `C:\Users\<YourName>\Documents\Deskhub\` (or `%LOCALAPPDATA%\Deskhub\` if your Documents folder is synced by OneDrive).
- **Development mode (`scripts\dev.cmd`):** `<project>\dev-data\` (kept completely separate from your real data).

Every folder inside contains a short `ABOUT-THIS-FOLDER.txt` explaining what is inside and whether it is safe to delete:

- `settings\` — App settings (`app-settings.json`), platform list (`platforms.json`), and profile list (`profiles.json`).
- `profiles\` — One folder per profile (`profile-1-me`, etc.) containing its isolated `logins-and-site-data\`.
- `logs\` — Daily plain-text logs (kept 14 days, redacted: no cookies, tokens, passwords, or conversations).
- `backups\` — Automatic copies saved before any file repair.
- `saved-files\` — Reserved for a future version (empty now).
- `app-internal\` — Internal Chromium cache files (safe to delete when Deskhub is closed).

**How to delete your data:**
- Inside Deskhub: **Settings > Data > Clear everything** (type `RESET` to confirm), or
- Close Deskhub and delete the `Documents\Deskhub\` folder in Windows Explorer.
- Uninstalling Deskhub **never** deletes your data folder automatically, so your logins stay safe unless you delete them yourself.

## 3. Running, Testing, and Rebuilding from This Folder

Nothing was installed globally on your laptop. Node.js lives portably inside `tools\node\`. Deleting this project folder removes every trace of the build environment.

Run these scripts from Command Prompt (or double-click them):

- **`scripts\dev.cmd`** — Builds the React interface and opens Deskhub in development mode.
- **`scripts\test.cmd`** — Runs all automated unit and structural tests (Vitest).
- **`scripts\build-exe.cmd`** — Runs tests, builds the interface, and creates both `.exe` files in `release\`.
- **`scripts\clean.cmd`** — Removes build output (`dist\`, `release\`) and temporary caches safely.

## 4. Project Folder Map

- `src\main\` — Electron main process (Node-side): manages windows, profiles, isolated sessions, navigation rules, settings, and logging.
- `src\preload\preload.js` — The small safe bridge exposing only named functions to the shell.
- `src\renderer\` — React interface (Sidebar, Home, OpenStrip, Settings, Dialogs, Toasts, CSS tokens).
- `src\shared\` — Shared constants and the single error-message catalogue.
- `assets\` — Monochrome app icon (`icon.ico`).
- `tests\` — Unit tests (`unit\`), Playwright shell test (`shell-e2e\`), local isolation test page (`fixtures\`), screenshots (`screenshots\`), and requirement trace (`TRACE.md`).
- `docs\` — Read-only copies of Box 1 and Box 2-3.
- `tools\node\` — Portable Node.js (`v26.13.0`).
- `.cache\` — Local npm, Electron, and builder caches.

## 5. Plain-English Glossary

- **Electron:** The desktop wrapper that displays Deskhub's window using the Chromium web engine.
- **Node.js:** The engine that runs JavaScript outside a web browser (stored portably in `tools\node\`).
- **React:** The library that draws Deskhub's sidebar, Home cards, pills, and Settings screens.
- **Vite:** The build tool that bundles React files into static files Electron loads.
- **Session isolation:** Giving each profile its own separate folder for cookies and logins so two people never share accounts.
