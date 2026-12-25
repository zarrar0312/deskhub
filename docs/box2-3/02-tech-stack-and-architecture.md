# 02. Tech Stack and Architecture

## 2.1 Stack (RECOMMENDED; the owner accepted Electron, React, plain JavaScript)

| Layer | Choice | Why |
|---|---|---|
| Desktop shell | **Electron** (current stable at build time, exact version pinned) | Packs the Chromium engine; per-profile isolated storage; produces a Windows `.exe`; the owner's developer knows the web stack. |
| Language | **JavaScript** (modern, ES2022+). **No TypeScript.** | Owner and developer can read it. |
| Interface | **React** (current stable, exact version pinned), function components and hooks only | Each screen part is a component so upgrades touch one piece. |
| Bundler (interface only) | **Vite** with the React plugin | Fast, simple; builds the interface into static files Electron loads. |
| Styling | **Plain CSS files with CSS variables** (the tokens in Box 1 file 02 section 2.10) | No framework to learn; tokens map one-to-one; light and dark by swapping variables. |
| State | React `useState`, `useReducer`, Context | No Redux or similar. |
| Icons | Small set of **hand-written inline SVG components** (monoline, 18px, 1.5px stroke) | Zero icon dependencies. |
| Main-process code | **CommonJS** modules in plain JavaScript | Simplest with Electron's main process. Renderer uses ES modules. |
| Logging | Own tiny module (`logger.js`), **no logging library** | Format is fixed by Box 1 4.6. |
| Unit tests | **Vitest** | Works with Vite; tests logic modules. |
| Shell UI tests | **Playwright with its Electron support**, used only against Deskhub's own shell window, **never against platform pages** | Verifies the shell. See 08-3. |
| Packaging | **electron-builder** (pinned), NSIS installer plus portable target | Standard way to get a `.exe`. |

**Dependency budget (02-1.1):** the runtime app may depend on **React and ReactDOM only**. Everything else is a build or test tool in `devDependencies`. Anything extra needs an entry in `DECISIONS.md` with the reason, and a note to the owner. Fewer packages means fewer breakages and fewer supply-chain risks.

**Version selection procedure (02-1.2):**
1. At build time look up the current stable release of each tool from its official source.
2. Prefer a release at least 14 days old, unless it contains a security fix.
3. Check the tool's release notes for breaking changes that affect this project.
4. Check compatibility pairs (Electron's bundled Node, Vite's required Node, electron-builder's supported Electron).
5. Pin exact versions (`save-exact`), commit `package-lock.json`, list in `DEPENDENCIES.md` with one-line reason and source URL.

## 2.2 Process architecture

Electron has three kinds of code. Keep them strictly separate:

```
MAIN PROCESS (Node-side, trusted)        src\main\
  - owns all data, files, profiles, sessions, windows, platform views, logging
  - the only place that touches the disk or the operating system

PRELOAD (tiny bridge, trusted)            src\preload\
  - exposes a small named API to the shell interface and nothing else

SHELL INTERFACE (React, untrusted-ish)    src\renderer\
  - draws sidebar, home, strip, settings, dialogs
  - cannot touch disk or Node; asks main process through the bridge

PLATFORM VIEWS (remote websites)          created by main
  - each is a separate isolated web view with NO bridge, NO preload, NO Node
```

### 2.2.1 Security settings (non-negotiable; rule IDs in file 05)

For the **shell window** and any shell overlay:
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- Preload exposes functions through `contextBridge` only; never exposes `ipcRenderer` itself.
- Content-Security-Policy header or meta tag restricting the shell to its own files (`default-src 'self'`; no remote scripts, no inline scripts, styles from own files; images `self` and `data:`).
- Shell never loads remote content.

For every **platform view**:
- Created with its profile's session (2.4).
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- **No preload script at all.** No `executeJavaScript`, no `insertCSS`, no `postMessage`, no script injection of any kind, no event hooks that read page content. This is what makes "never alter or read platform pages" enforceable by structure, not just by promise.
- Permission requests: all denied by default (handler returns false), except microphone only when the setting allows it (Box 1 2.9.9).
- No certificate-error override. Failed certificates show E-NET-005.
- User agent left at Electron's honest default. No spoofing (Box 1 6.5.2).

## 2.3 Window and view system

- **02-3.1** One main `BrowserWindow` (the shell) with a `WebContentsView` for the shell interface filling the window.
- **02-3.2** Each open platform is its own `WebContentsView` (create one when opened, destroy when closed or slept).
- **02-3.3** The active platform view is positioned exactly over the **main area rectangle** that the shell reports. The React layout measures the main area and sends its bounds to main (through the bridge) on mount, on every resize (observe size changes, debounce 16ms) and when the sidebar collapses.
- **02-3.4 Overlay problem (a known Electron limitation).** A native view sits above web content, so a shell dialog, menu or toast drawn in React would be hidden behind the platform view. **Solution (RECOMMENDED):** a second, transparent shell `WebContentsView` (the **overlay layer**) stacked above platform views. It is sized to the full window only while a dialog, menu or toast exists, and otherwise has zero size and ignores the mouse. The React shell renders dialogs, context menus and toasts into this overlay. **Fallback** if the overlay layer proves unreliable: hide the active platform view while a dialog or menu is open (show a flat dimmed placeholder of the main area) and render toasts in the top strip. Record the chosen approach and the evidence in `DECISIONS.md` and tell the owner in plain words.
- **02-3.5 Sleeping.** Sleeping destroys the platform view's web contents to free memory but keeps in memory (not on disk) the last page address for that run. Waking creates a new view and loads that address (or the start address if none).
- **02-3.6 Instant switching.** Switching between loaded platforms only changes which view is visible (and brings it to the front). No reload.
- **02-3.7 Focus.** After switching, keyboard focus goes into the platform view so the user can type immediately.
- **02-3.8 Zoom.** Applied with the web contents' zoom factor, stored per profile and platform (Box 1 2.9.10).
- **02-3.9 Loading line.** A 2px indeterminate line at the top of the main area drawn by the shell while the view reports loading. It must sit in the top strip's bottom border zone so it is not hidden by the view.

## 2.4 Profiles and session isolation (the most important technical point)

- **02-4.1** Each profile owns **one** persistent browser session stored at `<root>\profiles\<folderName>\logins-and-site-data\`.
- **02-4.2 RECOMMENDED mechanism:** create the session from that exact path (`session.fromPath`), so the data lands in the folder Box 1 demands. **Alternative** if path-based sessions cannot be made to work: name-based persistent partitions (`persist:profile-<id>`) with the application's data directory redirected so the data still ends inside `<root>`. If neither can reach the Box 1 layout, **OVERRIDE** the layout minimally, record why in `DECISIONS.md`, and tell the owner.
- **02-4.3** Application data directory (`userData`) is set early in startup to `<root>\app-internal\` so Chromium's own caches stay under the root folder too. Add this folder to Box 1's layout in `ABOUT-THIS-FOLDER.txt` wording ("Internal files the app needs. Safe to delete when Deskhub is closed.").
- **02-4.4** A session is created only when its profile becomes active, and is never used by another profile.
- **02-4.5** Switching profiles: close and destroy all platform views of the old profile first; only then create anything for the new one. Never two profiles active at once (Box 1 3.5.3).
- **02-4.6** Clearing logins: close the profile's views, clear the session's storage data and cache through the session's own clear functions, then delete the folder's leftover files, recreate the folder and its `ABOUT-THIS-FOLDER.txt`.
- **02-4.7** Deleting a profile: close views, clear storage, remove the folder, update `profiles.json` atomically.
- **02-4.8 Proof, not assumption.** Isolation is verified in Stage 4 with a local test website (file 08 section 8.4) before any real platform is touched.

## 2.5 Navigation guard (the rules of Box 1 6.4, as code design)

One module decides every navigation:
- Hooks: top-level navigation start, redirects, new-window requests, link activation.
- Input: the platform entry (`allowedHosts`, `authHosts`) and the target URL.
- Output: `stay`, `auth-window`, `external`, `block`.
- Matching: exact host or a true subdomain of an allowed host (so `evilclaude.ai.example.com` or `claude.ai.evil.com` never match). Compare the parsed hostname, never a substring of the URL.
- `external` hands off to the user's default browser through the operating system, only for `http` and `https` URLs; `mailto:` to the mail app; everything else `block`.
- Every decision is logged: host only, decision, platform id.
- The module is pure logic with **unit tests** including hostile cases (lookalike hosts, userinfo tricks like `https://claude.ai@evil.com`, mixed case, trailing dots, punycode, ports, uppercase schemes, `javascript:` and `data:` URLs).

## 2.6 The bridge (IPC contract)

The shell talks to main only through these named functions. Main **validates every argument** (type, length, allowed values) and answers with `{ ok: true, data }` or `{ ok: false, errorCode }`. Unknown channels are rejected and logged.

| Group | Functions |
|---|---|
| app | `getInfo()`, `getDiagnostics()` (redacted), `openDataFolder()`, `quit()` |
| settings | `get()`, `set(key, value)` (key must exist in the schema; value validated), `resetToDefaults()` |
| profiles | `list()`, `create(name)`, `rename(id, name)`, `remove(id)`, `select(id)` |
| platforms | `list()` |
| views | `open(platformId)`, `show(platformId)`, `close(platformId)`, `sleep(platformId)`, `wake(platformId)`, `reload(platformId)`, `setBounds(rect)`, `zoom(platformId, direction)`, `listOpen()` |
| data | `clearLogins()`, `clearEverything(confirmText)` |
| overlay | `setOverlayActive(boolean)` |
| events (main to shell) | `onViewState(platformId, state)`, `onHostChanged(platformId, host, secure)`, `onShortcut(name)`, `onToast(code, params)`, `onBanner(code)`, `onProfileChanged(profile)` |

Rules: no function returns file contents, cookies or page content. No function accepts a raw URL from the shell (the shell only names platform ids; addresses come from the registry in main).

## 2.7 Module map (main process)

| File | Job (Box 1 reference) |
|---|---|
| `main.js` | startup order and shutdown (Box 1 4.7) |
| `app-paths.js` | decide root folder, dev vs installed, OneDrive check (2.9) |
| `single-instance.js` | lock, focus existing window |
| `logger.js` | Box 1 4.6 format, redaction, retention |
| `json-store.js` | atomic read/write of JSON with schemaVersion |
| `settings-store.js` | defaults, validation, repair, migration |
| `profile-manager.js` | Box 1 file 03 |
| `session-manager.js` | 2.4 |
| `platform-registry.js` | Box 1 file 06, validation |
| `nav-guard.js` | 2.5 |
| `view-manager.js` | 2.3 |
| `window-state.js` | save and restore window bounds (Box 1 2.1.4) |
| `data-maintenance.js` | Box 1 4.8 |
| `ipc-handlers.js` | 2.6, validation |
| `error-catalogue.js` | codes and wording from Box 1 file 07, one source of truth |
| `shortcuts.js` | Box 1 2.13 (registered on the shell and relayed from platform views via the web contents' input events, **reading key presses only to match shortcuts, never other input**) |

Renderer organisation (`src\renderer\`): `App.jsx`, `components\` (Sidebar, NavItem, HomeGrid, PlatformCard, OpenStrip, Pill, HostBadge, SettingsPane, ProfilePicker, ProfileMenu, Dialog, Toast, Banner, ErrorView, Icon set), `screens\` (Home, Settings sections, Policy pages), `state\` (contexts and reducers), `styles\` (tokens.css, base.css, one CSS file per component). One component per file; file name equals component name.

## 2.8 Shell appearance implementation notes

- Tokens from Box 1 2.10 are defined once in `tokens.css` as CSS variables for dark and light; the theme is a `data-theme` attribute on the root. System mode listens to the Windows preference.
- Type scale, spacing scale, radius scale are variables too; components use only variables, never raw numbers (spacing exceptions only for 1px borders).
- Font size setting changes a single root scale variable.
- No gradients, shadows, blur, or images in the shell.
- Reduced motion removes all transitions through one root rule.
- Policy pages (privacy, terms) are bundled static text rendered by React.

## 2.9 Root folder resolution (app-paths.js)

- **Development run (`scripts\dev.cmd`):** root = `<PROJECT>\dev-data\`.
- **Installed or portable run:** root = `Documents\Deskhub\` (Box 1 4.2.1).
- **OVERRIDE (data safety):** if the Documents folder path contains `OneDrive` (Windows often syncs Documents), session data (browser databases) can be locked or corrupted by sync. In that case use `%LOCALAPPDATA%\Deskhub\` as the root instead, log it as WARN, and show the owner a one-line note in About ("Your Documents folder is synced by OneDrive, so Deskhub keeps its data in a local folder instead."). Record in `DECISIONS.md`.
- The chosen root is shown to the user in Settings > Data via "Open data folder" and in About.
- Writing is always atomic (Box 1 4.7.4).

## 2.10 Startup order (main.js)

1. Single-instance lock (second launch focuses the first, then exits).
2. Resolve root folder; create folder tree and `ABOUT-THIS-FOLDER.txt` files if missing.
3. Set application data directory (2.4.3).
4. Start logger; log `app.start` with version.
5. Read and validate settings, profiles, platforms (repair if needed).
6. Apply log retention.
7. Create the shell window (restore bounds) and load the shell interface.
8. Show profile picker or Home; activate the selected profile's session.
9. Apply startup behaviours (reopen platforms as sleeping, last platform, and so on).

Shutdown: save window state and open-platform list; destroy views; log `app.stop`.
