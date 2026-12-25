# 02. Front End Specification

All sizes are in logical pixels at 100% Windows scaling. All components must scale correctly at 100%, 125%, 150%, 175%, 200% display scaling.

## 2.1 Window and chrome

- **2.1.1 Type.** Single main window. Native Windows frame with the standard minimise, maximise, close buttons (no custom-drawn exotic frame in v1).
- **2.1.2 Title.** `<Active platform name> · Router`. On Home: `Router`. On Settings: `Settings · Router`.
- **2.1.3 Default size.** 1280 x 800. **Minimum size** 960 x 600. Below minimum the window refuses to shrink.
- **2.1.4 Remembered state.** Window position, size, maximised state and display are restored on next launch. If the saved display no longer exists, the window opens centred on the primary display at default size.
- **2.1.5 Single instance.** Launching Router a second time focuses the existing window.
- **2.1.6 Menu bar.** Hidden by default. No menu bar in v1.
- **2.1.7 Closing.** Closing the window quits the app (no tray icon in v1). Open platforms are not restored as live pages, but their list is remembered if setting `startup.reopenPlatforms` is on.

## 2.2 Layout zones

```
+--------+---------------------------------------------------+
|        |  Top strip (40)  [open-platform pills]  [address]  |
| Left   +---------------------------------------------------+
| nav    |                                                   |
| (220)  |        Main area (platform view / home /          |
|        |        settings)                                  |
|        |                                                   |
+--------+---------------------------------------------------+
```

- **2.2.1 Left navigation** width 220, collapsed width 56. Full height.
- **2.2.2 Top strip** height 40, spans the main area width.
- **2.2.3 Main area** fills the rest. Nothing overlays it permanently.
- **2.2.4 Dividers** 1px lines in token `border` between zones. No shadows.

## 2.3 Left navigation (control panel)

Top to bottom:

- **2.3.1 App mark.** Text "Router" in 14px semibold, 16px left padding, 48px high row. Plain text, no logo graphic in v1.
- **2.3.2 Primary items** (each row 36px high, 12px horizontal padding, 8px between icon and label, 6px corner radius):
  1. Home
  2. Open now (expandable group; lists open platforms, each row with name and a small dot if loaded)
- **2.3.3 Spacer** fills the middle.
- **2.3.4 Bottom items:**
  1. Profile switcher row: small circle with the profile's initial, profile name, chevron. Click opens the profile menu (2.7).
  2. Settings row (gear icon, label "Settings").
  3. Collapse toggle (chevron icon only).
- **2.3.5 Row states:** default, hover (background `surfaceHover`), active (background `surfaceActive` plus a 2px vertical bar on the left edge in `accent`), focus (2px focus ring), disabled (50% opacity).
- **2.3.6 Collapsed mode.** Only icons are shown, centred; labels appear as a tooltip after 400ms hover. The "Open now" group becomes a single icon with a count badge.
- **2.3.7 Icons.** One consistent monoline icon set, 18px, 1.5px stroke, colour `textMuted` (active: `text`). No filled or coloured icons.
- **2.3.8 Resize.** Not user-resizable in v1. Collapse is the only width control.

## 2.4 Home screen (platform boxes)

- **2.4.1 Header.** Title "Platforms" 20px semibold, subtitle in `textMuted` 13px: "Choose where to work." 32px top padding, 32px side padding.
- **2.4.2 Grid.** Responsive CSS grid, minimum card width 200, maximum 240, gap 16, cards stretch to fill. Typical 1280 window shows 4 per row.
- **2.4.3 Platform box (card).** Height 112. Background `surface`, 1px `border`, radius 8. Contents: monogram tile (36x36, radius 8, one letter of the platform name, background `surfaceActive`, 16px semibold), platform name (14px semibold), host line (12px `textMuted`, for example the platform's bare domain), and a state line at the bottom: "Not open", "Open", or "Open · sleeping".
- **2.4.4 Card behaviour.** Click opens (or focuses) that platform and navigates to its view. Hover: border becomes `borderStrong`. Focus ring when keyboard focused. Pressed: background `surfaceActive`.
- **2.4.5 Order.** Default registry order (file 06). User may reorder by drag in Settings > Platforms in a later version; v1 order is fixed.
- **2.4.6 Section "Open now".** Shown above the grid only when at least one platform is open: horizontal list of small chips for the open platforms (same style as strip pills).
- **2.4.7 Empty state.** Not applicable (registry is never empty). If the registry file is missing or corrupt see error E-DATA-004.
- **2.4.8 Logos.** v1 uses monogram tiles only. No third-party logos or brand colours inside Router's shell.

## 2.5 Open-platform strip (tabs that do not look like browser tabs)

- **2.5.1 Placement.** Left part of the top strip.
- **2.5.2 Element.** Each open platform is a **pill**: height 28, fully rounded (radius 14), horizontal padding 12, 6px gap to the next pill. Content: platform name (13px), a 6px state dot on the left (solid `text` if loaded, hollow ring if sleeping), a close "x" icon (14px) visible on hover and on the active pill.
- **2.5.3 Active pill.** Background `surfaceActive`, text `text`, 1px `borderStrong`. Inactive: transparent background, `textMuted`, hover `surfaceHover`.
- **2.5.4 Overflow.** When pills exceed available width, they shrink to a minimum of 96px; beyond that, a "More" pill with a count opens a small list.
- **2.5.5 Reorder.** Drag to reorder is allowed within the strip.
- **2.5.6 Middle click or the x** closes the pill and releases that platform view for this profile (session data stays; the user stays signed in).
- **2.5.7 Context menu (right click on pill):** Reload, Sleep (suspend), Close, Close others.
- **2.5.8 Maximum open.** Setting `memory.maxOpenPlatforms` (default 6, range 1 to 10). Opening beyond the max closes nothing automatically; it shows toast T-02 (see 2.8) and offers to sleep the least recently used platform.
- **2.5.9 No browser look.** No tab shapes, no new-tab button, no tab-drag-out-to-window.

## 2.6 Top strip, right side: page identity (read-only)

- **2.6.1 Content.** Shows the real host name of the page currently displayed, for example `claude.ai`, in 12px `textMuted`, with a small padlock glyph when the connection is secure.
- **2.6.2 Not an address bar.** It is not editable, not focusable for typing, and not a place to enter addresses. Click copies the host name.
- **2.6.3 Purpose.** Honesty: during sign-in, and always, the user can see exactly which site they are on. If the page is on an authentication domain different from the platform (for example a single sign-on provider), the host shows that real domain.
- **2.6.4 Insecure page.** If a page is not secure, the padlock becomes a warning glyph and the host text becomes `warning` colour. Router does not bypass certificate errors (see E-NET-005).
- **2.6.5 Reload button.** A 28x28 icon button left of the host: reloads the current platform view.

## 2.7 Profile picker and switcher

- **2.7.1 Switcher menu** (from the left navigation row): list of profiles (initial circle, name, check mark on current), divider, "Manage profiles" (opens Settings > Profiles).
- **2.7.2 Switching.** Selecting another profile shows dialog D-03 only if platforms are open ("Switching profile will close open platforms. Your logins stay saved. Continue?"). On confirm: all platform views close, the profile changes, Home is shown.
- **2.7.3 Startup picker.** If there is more than one profile and `profiles.askAtStartup` is on (default on), a centred full-window picker appears at launch: title "Who is using Router?", a row of profile tiles (96x96, radius 12, initial 32px, name below). Click or press Enter to choose. No password in v1.
- **2.7.4 Single profile.** With one profile, no picker is shown and the switcher row shows that profile with "Add profile" in its menu.

## 2.8 Dialogs, toasts, empty states

- **2.8.1 Dialogs** appear only for destructive or irreversible actions. Width 420, radius 10, background `surface`, 1px `border`, scrim 50% black. Title 16 semibold, body 13, buttons right-aligned: secondary left, primary right. Destructive primary uses `danger` text on `surfaceActive`, never a bright red fill.
- **2.8.2 Dialog catalogue:**
  - D-01 Delete profile: "Delete profile 'NAME'? Its saved logins and data on this laptop will be removed. This cannot be undone."
  - D-02 Clear data: "Clear saved logins for 'NAME'? You will need to sign in to each platform again."
  - D-03 Switch profile (see 2.7.2).
  - D-04 Reset app: "Reset Router to its defaults? Profiles and logins are kept."
  - D-05 Clear everything: "Remove all profiles, logins, settings and logs? Router will restart as new."
  - D-06 Quit with many open: not used in v1.
- **2.8.3 Toasts** bottom-right of main area, width 320, auto-dismiss after 4s (errors 8s), maximum 2 visible. Catalogue:
  - T-01 "Copied host name."
  - T-02 "You have NAME open platforms. Sleep the one you used least?" with action "Sleep it".
  - T-03 "NAME is sleeping. Reloading..." (shown only if reload takes longer than 600ms).
  - T-04 "Settings saved." (shown only for settings with a visible delay; most apply instantly and show nothing).
- **2.8.4 Empty states** are plain text in `textMuted`, centred, one sentence, no illustration.

## 2.9 Platform view (main centre area)

- **2.9.1 Content.** The platform's own official page, full size of the main area, untouched by Router.
- **2.9.2 Router never alters it.** No injected style, script, overlay, banner, watermark, recolouring, or element hiding. The user sees exactly what the platform serves.
- **2.9.3 Isolation.** Each platform view runs in the active profile's session data (file 03). Views cannot read each other.
- **2.9.4 States** of a platform view:
  1. Not created (never opened this run)
  2. Loading (progress line, 2px, at the top of main area, `accent` colour, indeterminate)
  3. Loaded
  4. Sleeping (suspended; shows centred text "NAME is sleeping. Click to wake." plus a Wake button; selecting the pill auto-wakes)
  5. Failed (see file 07)
  6. Sign-in blocked (see E-SIGN-001)
- **2.9.5 Switching.** Selecting an already-loaded platform shows it within 100ms with its scroll position and typed text preserved.
- **2.9.6 Links.** Links that stay on the platform (or its declared sign-in domains) open inside the view. Any other link opens in the user's default browser via the system, with toast T-05 "Opened in your default browser." This keeps Router from becoming a browser.
- **2.9.7 Pop-ups** (new windows requested by a page) for sign-in flows on declared auth domains open as a small modal window titled with the real host; all others open in the default browser.
- **2.9.8 Downloads.** A download starts a save dialog (Windows standard). Files go where the user chooses. v1 does not manage files itself.
- **2.9.9 Permissions** (microphone, camera, notifications, clipboard): denied by default and not prompted; a platform needing one shows its own message. Setting `privacy.allowMicrophone` (default off) may enable the microphone for voice features.
- **2.9.10 Zoom.** Ctrl+plus, Ctrl+minus, Ctrl+0 zoom the platform view only, remembered per platform and profile, range 50% to 200%.

## 2.10 Theme tokens

| Token | Dark | Light |
|---|---|---|
| bg | #0E0E10 | #FFFFFF |
| surface | #151517 | #F6F6F7 |
| surfaceHover | #1C1C1F | #EDEDEF |
| surfaceActive | #232327 | #E4E4E7 |
| border | #2A2A2E | #E1E1E4 |
| borderStrong | #3A3A40 | #C9C9CF |
| text | #EDEDEF | #131315 |
| textMuted | #8C8C94 | #6B6B73 |
| focusRing | accent | accent |
| warning | #C9A227 | #8A6D00 |
| danger | #D4675F | #B3372F |

- **2.10.1 Accent options** (muted): Mono (default: same as `text`), Slate blue #5B7FBF, Sage #6E9A80, Amber #B8903B, Plum #8C6FA6. Only one accent is active at a time.
- **2.10.2 Theme modes:** Light, Dark, System (default System). Switching applies instantly with no flash.
- **2.10.3 Contrast.** All text meets at least 4.5:1 against its background in both themes.

## 2.11 Typography

- **2.11.1 Font.** Segoe UI Variable (Windows system font) with fallback Segoe UI, then system sans-serif. No bundled decorative fonts.
- **2.11.2 Scale** (default size "Medium"): caption 12/16, body 13/20, label 13/20 semibold, subtitle 14/20 semibold, title 20/28 semibold, picker initial 32/40.
- **2.11.3 Font size setting** scales the shell only: Small 0.92x, Medium 1.0x, Large 1.12x. Platform pages are not affected.

## 2.12 Spacing, radius, elevation, motion

- **2.12.1 Spacing scale:** 4, 8, 12, 16, 24, 32, 48.
- **2.12.2 Radius:** 6 (rows, inputs), 8 (cards), 10 (dialogs), 14 or full (pills).
- **2.12.3 Elevation:** none. Separation is by 1px borders and surface tone only.
- **2.12.4 Motion:** only opacity and background transitions, 120ms ease-out. No sliding, bouncing, parallax. Setting `appearance.reduceMotion` removes all transitions; it also follows the Windows "show animations" setting.

## 2.13 Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+1 to Ctrl+9 | Switch to the Nth open platform |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous open platform |
| Ctrl+W | Close current platform |
| Ctrl+R / F5 | Reload current platform view |
| Ctrl+H | Go Home |
| Ctrl+, | Open Settings |
| Ctrl+B | Collapse or expand the left navigation |
| Ctrl+Shift+P | Open the profile menu |
| Ctrl+plus / minus / 0 | Zoom the platform view |
| F11 | Toggle full screen |
| Esc | Close dialog or menu |

Shortcuts apply when focus is in the shell or in a platform view; none may override a platform's own typing in a text box (no single-letter shortcuts).

## 2.14 Accessibility

- **2.14.1** Every interactive element reachable by Tab in a logical order; visible 2px focus ring.
- **2.14.2** All controls have accessible names for Windows Narrator.
- **2.14.3** Honour Windows high-contrast mode (use system colours).
- **2.14.4** Minimum hit target 28x28 for icon buttons, 36 for rows.
- **2.14.5** Colour is never the only carrier of meaning (state dots paired with text or shape).
