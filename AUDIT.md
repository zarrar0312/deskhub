# Desk Hub V1 — Phase 0 Audit (`AUDIT.md`)

Every statement is marked **VERIFIED** (directly observed in files), **INFERRED**, or **ASSUMED**.

## 1. Stack, Architecture, and Rendering
- **Shell & Runtime (VERIFIED):** Electron `45.2.3` (`package.json`), Node.js `26.13.0` portable (`tools\node\`), Vite `8.3.6` + `@vitejs/plugin-react` `6.2.1`.
- **UI & Icons (VERIFIED):** React `19.3.1` + ReactDOM `19.3.1` (`package.json`). Plain CSS with CSS custom properties (`src\renderer\styles\tokens.css`, `base.css`, `sidebar.css`, `home.css`, `strip.css`, `settings.css`, `overlays.css`). Hand-written inline monoline SVG icons (`src\renderer\components\Icon.jsx`).
- **State Management (VERIFIED):** React `useReducer` + Context (`src\renderer\state\reducer.js`, `src\renderer\state\AppContext.jsx`).
- **Storage (VERIFIED):** Atomic JSON files (`src\main\json-store.js`) in `Documents\Deskhub\` (or `dev-data\` in dev) managed by `settings-store.js`, `platform-registry.js`, and `profile-manager.js`.
- **Session Isolation (VERIFIED):** `src\main\session-manager.js` uses `electronSession.fromPath(folder)` per profile/account (`profiles\<folderName>\logins-and-site-data\`).
- **Tabs, Splits, and Left Tree (VERIFIED):**
  - Global top strip: `src\renderer\components\OpenStrip.jsx` + `Pill.jsx` + `HostBadge.jsx`.
  - Split panes: `src\renderer\screens\PlatformScreen.jsx` (horizontal flex panes with `col-resize` dividers, 24px headers, `views:setLayout` IPC).
  - Left tree: `src\renderer\components\Sidebar.jsx` renders `Tool box`, `Tool explorer` (collapsible account folders -> platform files), `+ Add account`, `Profile` switcher, `Settings`, and `<` collapse toggle at bottom.
- **Drag and Drop (VERIFIED):** Native HTML5 drag-and-drop (`draggable`, `onDragStart`, `onDragOver`, `onDrop` with `dataTransfer.setData('text/plain', platformId)`) in `Sidebar.jsx` and `PlatformScreen.jsx`.

## 2. Every Code Path Writing Accounts, Profiles, Nicknames, or `User N`
- `src\main\profile-manager.js` (`VERIFIED`):
  - `createFirstProfile()` (line 103): creates `'Me'` on first run when `profiles.json` is missing.
  - `create(name, email)` (line 181): creates a profile/account; if `name` is empty, defaults to `` `User ${state.nextNumber}` `` (`nextNumber` only increments, so deleting `User 3` still produces `User 4` — **causes B-04**).
  - `rename(id, name)` (line 196): updates `displayName`.
- `src\main\ipc-handlers.js` (`VERIFIED`):
  - `profiles:create` (line 100): allows creating a profile with just a name and **no login evidence** (**causes B-01, B-03**).
  - `profiles:loginGoogle` (line 123): creates `User N` **immediately before** the user finishes signing into `https://accounts.google.com/` (**causes B-01, B-02** — if the user closes the Google window without logging in, `User N` remains in `profiles.json` with no login!).
- `src\renderer\screens\settings\ProfilesSettings.jsx` (`VERIFIED`): UI to create/rename/delete profiles without login.

## 3. UI String Occurrences (`Profiles`, `Manage profiles`, `Behaviour`, `Privacy`, `About`, `Data`, `Appearance`)
- `src\renderer\screens\SettingsPane.jsx` (`VERIFIED`): `SECTIONS` array lists `Appearance`, `Behaviour`, `Profiles`, `Accounts`, `Data`, `Privacy`, `About`.
- `src\renderer\components\ProfileMenu.jsx` (`VERIFIED`): `"Manage profiles"`, `"Add profile"`.
- `src\renderer\components\Sidebar.jsx` (`VERIFIED`): profile switcher row (`Mansoor` / `Me`), `+ Add account`.
- `src\renderer\screens\settings\ProfilesSettings.jsx`, `AppearanceSettings.jsx`, `BehaviourSettings.jsx`, `DataSettings.jsx`, `PrivacySettings.jsx`, `AboutSettings.jsx` (`VERIFIED`).

## 4. Bug Register Mapping (`B-01` to `B-18`)
- `B-01`, `B-02` (Accounts without login / nickname-only entries): `src\main\ipc-handlers.js` (`profiles:loginGoogle`, `profiles:create`), `src\main\profile-manager.js`.
- `B-03`, `B-05`, `B-06` (Profile/Account collision, startup picker, Profiles UI): `src\renderer\components\ProfilePicker.jsx`, `ProfileMenu.jsx`, `Sidebar.jsx`, `SettingsPane.jsx`, `ProfilesSettings.jsx`, `AppContext.jsx`.
- `B-04` (Default numbering skips after delete): `src\main\profile-manager.js` (`state.nextNumber`).
- `B-07` (Drag and drop sticky): `src\renderer\screens\PlatformScreen.jsx` (native HTML5 DnD + `ResizeObserver` without `requestAnimationFrame` throttling).
- `B-08`, `B-09`, `B-13` (Global top strip, browser-like pills, moving plus button): `src\renderer\components\OpenStrip.jsx`, `Pill.jsx`, `strip.css`.
- `B-10`, `B-11` (Sidebar toggle at bottom, settings icon): `src\renderer\components\Sidebar.jsx`, `Icon.jsx`.
- `B-12`, `B-18` (Settings has no close X, extra sections): `src\renderer\screens\SettingsPane.jsx`.
- `B-14` (No vertical splits, no 360px floor): `src\renderer\screens\PlatformScreen.jsx`.
- `B-15` (File/folder list in sidebar): `src\renderer\components\Sidebar.jsx`.
- `B-16`, `B-17` (Account Picker look & card sizing): `src\renderer\components\HomeGrid.jsx`, `ProfilePicker.jsx`.

## 5. Installed Skills & Libraries
- **Project libraries (`package.json`, VERIFIED):** `react@19.3.1`, `react-dom@19.3.1`, `electron@45.2.3`, `vite@8.3.6`, `vitest@5.1.0`, `@playwright/test@1.65.0`, `electron-builder@26.18.1`.
- **Antigravity skills (`C:\Users\ASUS\.gemini\config\skills\`, VERIFIED):** `superpowers` (15 skills), `addyosmani/agent-skills` (13 skills), `vercel-labs/agent-skills` (9 skills).
