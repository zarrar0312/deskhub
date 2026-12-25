# 08. Acceptance, Scope and Future

## 8.1 Version 1 scope (in)

1. Windows desktop app delivered as an installer `.exe` plus a portable run option if the build tool allows.
2. Left navigation, Home with platform boxes, open-platform pill strip, platform views, Settings (all six sections).
3. Up to 10 platforms in registry, seven enabled by default.
4. Several platforms open at once, with sleep and wake.
5. Up to 8 offline profiles with isolated logins.
6. Local-only data in one named folder; runtime log; backup and repair.
7. Light, dark, system themes; muted accents; font size; reduced motion.
8. Privacy policy and terms pages bundled; About with honest limits.
9. English only.

## 8.2 Out of scope for v1 (do not build)

- Any automation: typing into platform pages, reading replies, routing one question to several platforms, scraping, scripting, injecting styles or scripts into platform pages.
- Any change to the look of platform pages, including recolouring.
- Hiding the real address or origin of any page.
- Cloud sync, accounts, analytics, auto-update, crash reporting to a server.
- Custom platforms, ad blocking, bookmarks, history, search bar, general browsing.
- Profile passwords, encryption of the data folder.
- Saved-files manager (reserved folder only).
- Mobile versions.

## 8.3 Acceptance tests (every one must pass on a real Windows laptop before delivery)

**Layout and look**
- A-L1 Window opens at 1280x800, cannot shrink under 960x600.
- A-L2 Left navigation shows Home, Open now, profile row, Settings, collapse; collapse works with Ctrl+B and the click.
- A-L3 Home shows one box per enabled platform; clicking opens that platform.
- A-L4 Pills show name, dot, close; look nothing like browser tabs; no address entry field anywhere.
- A-L5 Host name of the current page is shown and is accurate for at least three different pages including a sign-in page.
- A-L6 Light and dark themes both meet contrast (file 02 2.10.3); System follows Windows live.
- A-L7 Display scaling 100/150/200% shows no clipped or overlapping text.

**Platform behaviour**
- A-V1 Each enabled platform loads its real page (record works/partly/blocked per platform).
- A-V2 Opening three platforms and switching between them is under 100ms and preserves each page state.
- A-V3 Closing a pill releases it; reopening works.
- A-V4 Sleep and wake work; sleeping shows the message.
- A-V5 An external link opens the default browser, not Router.
- A-V6 Router adds nothing to any platform page (verified by inspection that no styles, scripts or overlays are injected).

**Profiles**
- A-P1 Sign into one platform as profile 1; switch to profile 2; that platform asks to sign in again.
- A-P2 Sign in as profile 2 with a different account; switch back; profile 1 is still signed in with its own account.
- A-P3 Restart Router; both profiles keep their logins.
- A-P4 Delete profile 2; its folder is gone; profile 1 is unaffected.
- A-P5 Clear logins on profile 1; profile 2 unaffected.

**Data**
- A-D1 Root folder has exactly the layout in file 04 4.3 with an ABOUT-THIS-FOLDER.txt in each folder.
- A-D2 Corrupt `app-settings.json` by hand; Router starts, shows E-DATA-001, backup exists.
- A-D3 Kill the app during a settings change; no half-written file results.
- A-D4 Log lines follow the format; no cookies, tokens, passwords, paths or conversation text appear in any log after a full test session (search the logs).
- A-D5 Log files older than 14 days are removed.
- A-D6 Router makes no network connection of its own (verified with a network monitor while on Home and Settings).

**Errors**
- A-E1 Disconnect the internet: E-NET-001 appears with the exact wording of file 07.
- A-E2 Each code in file 07 can be triggered or simulated and shows its wording, buttons and small code.

**Quality**
- A-Q1 No test crashes the app. No half-working feature remains.
- A-Q2 Every requirement ID in files 02 to 07 is either passing a test above, passing a manual check listed in the build log, or explicitly reported as not done.

## 8.4 Defaults for gaps (when this box is silent)

1. Choose the simplest option that matches the philosophy in file 01.
2. Prefer fewer elements, fewer colours, fewer settings.
3. Prefer user data safety and privacy over convenience.
4. Record the choice and the reason in the build log and list it in the delivery message so the owner can approve or change it.
5. If the choice would change what is stored on disk or what the user sees on a platform page, stop and ask.

## 8.5 Delivery message format (how the builder reports to the owner)

Plain English, short, in this order: what works, what you tested and how, what does not work yet (with the plain reason), choices you made where the box was silent, what you need from the owner. No jargon, no code in the message, no claims that were not tested.

## 8.6 Future list (not v1; revisit after months of daily use)

- Saved files: store prompts or documents the user saves from platforms in `saved-files\` and show them inside Router.
- Custom platforms (user adds an https address, with clear warning).
- Drag-to-reorder platforms on Home.
- Optional profile lock (password or Windows Hello).
- Portable data location chooser; export and import profiles.
- Auto-update.
- Tray icon, quick launch hotkey.
- More languages.
- The separate bigger project: a local small-model agent for everyday file and planning tasks using an existing open-source harness, with confirmation before any deleting, moving or sending, and read-only by default. This is a different product and is not part of Router.

## 8.7 Before public release (owner checklist)

- Read each platform's current terms on embedding and multiple accounts and decide the product's stance.
- Have the privacy policy and terms wording reviewed.
- Re-verify every registry address (file 06 6.2.2).
- Use the app daily for the planned months and fix what daily use reveals.
- Choose a final product name and check it does not clash with an existing product or trademark.
