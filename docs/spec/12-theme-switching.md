---
file: 12-theme-switching.md
purpose: Defines how light and dark themes are applied, stored, and synchronized with the Electron window.
depends_on: [00, 03, 11]
last_updated: 2026-12-29
---

# 12. Theme Switching

## 1. Objective
Two themes, applied instantly, remembered across launches, with no flash of the wrong theme at startup. The control lives in the profile dropdown (11), not in the top bar.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| TH-01 | Themes | light and dark | [LOCKED] |
| TH-02 | Control location | profile dropdown, text only | [LOCKED] |
| TH-03 | Mechanism | `data-theme` set to "light" or "dark" on `<html>` | [PROPOSED] |
| TH-04 | Persistence | key `theme` in the existing JSON settings store | [PROPOSED] |
| TH-05 | First launch default | follow the Windows app mode once, then persist | [OPEN] |
| TH-06 | "System" option | not offered | [OPEN] (owner asked for light and dark only) |
| TH-07 | Transition on switch | none (instant) | [PROPOSED] |
| TH-08 | Sync native window theme | set `nativeTheme.themeSource` from the chosen theme | [PROPOSED] |

## 3. Mechanism
1. Main process reads the stored theme before creating the window (or reads it synchronously in preload via a safe IPC) and exposes it through the preload bridge as `window.deskhub.theme.get()`.
2. An inline script at the top of the renderer HTML sets `document.documentElement.dataset.theme` before first paint. (If the Content Security Policy forbids inline scripts, place it as a tiny external file loaded with `<script src>` before the stylesheet; do not loosen the CSP.)
3. Choosing a theme: renderer calls `window.deskhub.theme.set("dark")`; main validates the value (only "light" or "dark"), stores it, calls `nativeTheme.themeSource = value`, and replies; renderer sets the attribute.
4. All colors come from tokens (03); no component reads the theme directly.
5. Never use a CSS `transition` on `background-color` globally to animate the switch.

## 4. Reference URLs
- Electron nativeTheme: https://www.electronjs.org/docs/latest/api/native-theme
- Electron dark mode tutorial: https://www.electronjs.org/docs/latest/tutorial/dark-mode
- prefers-color-scheme: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme
- Electron contextBridge: https://www.electronjs.org/docs/latest/api/context-bridge

## 5. Acceptance criteria
- Launch in dark, quit, relaunch: dark is applied before first paint (record a startup screenshot at 0ms and 200ms; no white flash).
- Switching changes every surface, text, border, and icon color in one frame.
- The stored value is only "light" or "dark"; invalid values fall back to the default (TH-05).
- `nativeTheme.themeSource` matches the selection (native menus and scrollbars follow).

## 6. Boundaries
Always: validate IPC input; expose only `get` and `set` through the bridge.
Ask first: adding a System option; animating the switch.
Never: toggle theme from the top bar; leave a stale theme class; expose the raw settings store to the renderer.

## 7. Out of scope
Per-platform themes; custom accent colors.
