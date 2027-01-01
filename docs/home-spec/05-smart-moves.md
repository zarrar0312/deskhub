# 05 Smart moves (features 9 to 16)

Picture: `deskhub-smart-moves.svg`. Nothing here is visible until the pointer or a key asks for it.
Only one of peek, menu, account list or popup may be open at a time. None of them opens during a drag.

## 9. Rewind
- Data: each time the pane arrangement changes, wait 2 s, then save: platforms, account per pane, layout shape, each pane's address, time. Keep the last **5 different** arrangements. Local only.
- Pointer over the Continue card's **picture** (360 × 168): the width is split into as many equal zones as there are saved arrangements (2 to 5), left = oldest, right = newest. The tick count and "last n" / "n of N" follow that number. A 1.5 px `--sky` line follows the pointer; above the card a dark pill (radius control, 28 high, white 12 / 500) shows the time, e.g. "Yesterday 6:12".
- The card shows that zone's arrangement: label "EARLIER", names, detail, "n of 5", the matching tick in `--sky`, button text "Bring this back".
- Click the picture or the button: open that arrangement.
- Pointer leaves: back to the newest in 120 ms.
- Keyboard: card focused, Left and Right arrows step.
- Fewer than 2 saved: no line, no ticks.
- It restores pages, **not** unsent typing. Never try to.

## 10. Peek
- Trigger: pointer rests on a card (not on its chip or dots) for **500 ms** without moving more than 4 px. A thin `--sky` ring (34 px) fills around the pointer's spot on the card during the wait.
- Only for a card opened before. Otherwise nothing.
- Panel 320 × 232, radius large, white, 1 px `--border-strong`, `--sh-2`. 24 to the right of the card, vertically centred on it; flip left if there is no room; keep 8 inside the window.
- Content: picture at 12, 12, 296 × 164, radius 12. "{platform} · {account}" 14 / 600 at x 16, baseline 200. "Where you left it, {time}" 12 `--muted`, baseline 219. Keycap "Space" at x 252, y 194.
- Pointer leaves card and panel: close after 100 ms. Space: keep it open until Esc or a click elsewhere. Click the picture: open the page.
- Picture: when a page is left or the app closes, `webContents.capturePage()`, resize to 592 × 328 (cover, from the top), save as JPEG quality 70 in `userData/peek/`, one file per platform and account.
- Privacy: pictures can show private chats. Settings switch "Show page previews" (on by default). Off = no capture and delete the folder. Removing a card, signing out, or a Guest session deletes its pictures; Guest is never captured.

## 11. Scroll on the account name
- Pointer over the chip (circle + name): chip gets a `--sky-bg` pill (24 high, radius 12) with `caret-up-down` 12.
- Wheel down = next account, up = previous; one notch = one account (touchpad: one step per 40 px, at most one per 120 ms). Order as in the account picker, Guest last. Stops at both ends. The page does not scroll while over the chip.
- The name slides 8 px with a fade, 120 ms.
- Saves the account **for that card only**. Never signs anyone in or out, never copies cookies.
- Click the chip: a list (rows 44, radius full, chip + name, `check` on the current one). Arrows and Enter work. Not for local tools.

## 12. Paste a link
- Ctrl+V with no field focused and the clipboard holding one `http(s)` address or a bare domain. Anything else: do nothing.
- Popup 384 × 296, radius large, white, `--sh-2`, centred on the window, no dark backdrop.
- Logo tile 48 at (24, 24) · name 18 / 600 at x 88, baseline 45 · host 13 `--muted`, baseline 65 · X at right 28, y 36.
- "Category" 12 / 500 `--muted`, baseline 108. Chips 32 high from y 120, 8 apart (chosen: ink, white text; others `--soft`). Default: the category of the tab you are on, else the first.
- "Opens with", baseline 184; account chip and name at y 206 with `caret-down`.
- Button x 24, y 232, 336 × 40, ink: "Add to {category}".
- Enter adds. Esc or X or click outside closes. No Cancel button.
- Name: from the page title or the host ("notion.so" → "Notion"), editable on click. Logo: see `07-logos.md`; never wait for it — show the globe and swap when ready.
- Already added: popup shows "Already added" and the button reads "Open".

## 13. Drag one card onto another
- Drag starts after 6 px of movement. The lifted card follows the pointer, tilted −3°, `--sh-2`, cursor `grabbing`. Its old cell shows a dashed outline.
- Over the **middle 60%** of another card: that card gets a 1.5 px `--sky` border and a dashed `--sky` outline 6 outside; a 160 × 112 preview with both logos as two panes appears beside it. Release = open both side by side (target left, dragged right). Card order does not change.
- Over the outer 20% or a gap: other cards slide to make room (240 ms). Release = reorder and save.
- Release on a category tab: move the card to that category. Release anywhere else outside the grid, or Esc: it returns to its place (240 ms).
- Keyboard: focus a card, Alt + arrows reorders; B opens beside.

## 14. Light on nearby card edges
- One pointer position drives all cards (CSS variables on the grid, updated once per animation frame).
- Each card has a 1.5 px edge overlay: `radial-gradient(190px circle at var(--x) var(--y), #0EA5E9, rgba(99,102,241,.45) 55%, transparent 100%)`, masked to the border only.
- Only the edges light; the card fill never changes. Off while dragging, in list view, and with reduced motion.

## 15. Press feel
Every button, card, tab and chip: hover up 1 px in 120 ms (rail items never lift or move; only their hover circle appears), press `scale(.97)` in 80 ms, release 160 ms. Icon buttons press to `scale(.96)`. Press is visible even for a very fast click. No sound.

## 16. One highlight that glides
- Tabs: a single underline element moves and resizes from the old tab to the new one in 240 ms (`transform` only, use scaleX).
- Rail: a single active circle slides to the new item in 240 ms.
- A second click during the glide redirects from the current position.
