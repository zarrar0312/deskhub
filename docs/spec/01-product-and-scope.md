---
file: 01-product-and-scope.md
purpose: Defines the product, the stack, the current screen inventory, and the scope of the current phase.
depends_on: [00]
last_updated: 2026-12-29
---

# 01. Product and Scope

## 1. Objective
DeskHub is an offline-first Windows desktop launcher ("all-in-one workspace for productivity, development and more") that puts AI platforms and tools in one place. The app works fully offline. The only online behavior is checking for updates and notifications.

## 2. Current screen inventory (from the owner's screenshot, 2026-12-28)
Window: custom or native title bar reading "Deskhub", with minimize, maximize, close.
Left sidebar: DeskHub logo and name, collapse icon, items Tool box (selected), Tool explorer, Library, Local AI, AI Models; footer item Settings and a faint version label "v0.1.0".
Top bar: wide search field (search icon, a typewriter-style placeholder that types "Press Ctrl..." as a shortcut hint, see note), then at right: a sun icon button (theme), a refresh icon button, and a profile pill showing an "M" avatar and the name "Mansoor".
Hero banner: "Welcome back, Mansoor!" with subtitle "Your all-in-one workspace for productivity, development and more." and a blue wave illustration.
Platforms section: title "Platforms", subtitle "Choose where to work"; filter chips All, AI Assistants, Search, Local AI, Open Now; grid/list toggle; "Add Platform" button.
Recently used row: ChatGPT, Claude, Gemini, DeepSeek with prev/next arrows.
Platform cards (each: icon, name, host, status "Not open", chevron): ChatGPT (chatgpt.com), Claude (claude.ai), Gemini (gemini.google.com), DeepSeek (chat.deepseek.com), Grok (grok.com), Perplexity (perplexity.ai), Kimi (kimi.com), chess.com, Local Chat (on this PC, 127.0.0.1), Local Work (on this PC, 127.0.0.1), Models (on this PC, 127.0.0.1).

NOTE (search placeholder): the text "Press Ct" in the owner's photo was an auto-typing animation caught mid-type. It is intentional. Do not treat it as a bug and do not modify the search bar.

## 3. Scope of the current phase
IN SCOPE (top bar right cluster only):
1. Remove the theme icon button; the notification bell takes its slot. [LOCKED]
2. Keep the refresh icon button; restyle it. It will be removed at final polish. [LOCKED]
3. Replace the profile pill with the avatar-to-pill component and the new account dropdown. [LOCKED]
4. Foundation needed by the above: tokens (03), typography (04), spacing (05), icons (06), motion (07), theme mechanism (12).

OUT OF SCOPE until the owner assigns it: search bar, sidebar, hero banner, platform grid and cards, recently used row, filter chips, Add Platform, settings screens, AI gateway, local AI, window frame.

## 4. Product constraints
- Offline-first: every screen must render with no network. Network failures must never show error dialogs for background checks (see 15).
- Platform cards open remote websites (chatgpt.com and others). The embedding mechanism is unknown to this pack; discovery is task T0 in file 20.
- Single-user desktop app; multi-account means several signed-in identities on one device (see 16).

## 5. Acceptance criteria for this file
- The agent can state, without reading code, what DeskHub is, which screens exist, and which are in scope.
- The agent reports the real window frame type (native or custom, with drag regions) after discovery.

## 6. Boundaries
Always: confine edits to the in-scope list; report discoveries that affect scope.
Ask first: any change to the window frame, sidebar, or platform grid.
Never: modify the search bar or its placeholder animation; change platform URLs; add telemetry.

## 7. Out of scope
Redesign of any out-of-scope item. Observations about them live in file 19 as backlog.
