# 02 Window frame, title strip, side rail (features 1, 2, 3)

Pictures: `deskhub-home.svg`, `deskhub-home-rail-open.svg`, `deskhub-rail-and-search.svg` panels 1 to 3.
Coordinates are `x, y` from the top left of the window content.

## 1. Frame
- Window background `--frame`.
- White panel: x 56 to 1528, y 44 to 808 (right gap 8, bottom gap 8). Fills the window at every size with those gaps. Radius page (28), 1 px `--border`, `--sh-1`.
- The panel corners stay rounded when the window is maximised (they are drawn inside the app).

## 2. Title strip (height 44)
- `BrowserWindow`: `titleBarStyle: 'hidden'`, `titleBarOverlay: { color: '#F4F5F7', symbolColor: '#3C4043', height: 44 }`. Keep the native minimise, maximise, close.
- The strip drags the window (`-webkit-app-region: drag`). Every button inside it: `no-drag`.
- Rail toggle: icon `sidebar-simple` 20, centre (28, 22), `--muted`, 32 px target. Click = pin or unpin (same as Ctrl+B).
- Wordmark: `assets/deskhub-wordmark.svg`, left 56, top 14, width 91, height 16. Not clickable.
- Nothing else in the strip.

## 3. Feature 1: rail at rest
Width 56, colour `--frame`, no border, no divider lines, no labels, no logo.

| Item | Icon (`assets/icons/`) | Centre y | Opens |
|---|---|---|---|
| Tool box (home) | house | 72 | existing home |
| Tool explorer | stack | 120 | existing screen |
| Library | squares-four | 168 | existing screen |
| Local AI | robot | 216 | existing screen |
| AI Models | sparkle | 264 | existing screen |
| Theme | sun | window height − 118 | existing theme switch |
| Settings | gear-six | window height − 70 | existing settings |
| Account | orb | window height − 22 | existing account picker |

Map these to the screens that exist today. If the names do not match one to one, list them and ask.

- All centres at x 28. Icons 20, line style, `--muted`. Items 48 apart.
- **Active item:** white circle 40 × 40, 1 px #E7E9ED, `--sh-1`; icon is the `-fill` file in `--ink`.
- **Hover (not active):** circle 40 in `--hover`, icon `--ink`, 120 ms.
- **Account orb:** circle 28, `radial-gradient(circle at 32% 28%, #BAE6FD, #0EA5E9 50%, #4338CA 100%)`, the account's first letter, white, 11.5 / 600. This letter is a person's initial, not a platform logo.
- Tooltips: none while the rail can open on hover.

## 4. Feature 2: opens when the cursor reaches it
- Trigger: pointer anywhere inside x 0 to 56, y 44 to bottom. Wait **120 ms**; if the pointer left, cancel. The toggle button in the title strip does not trigger it.
- Then width 56 → **224** in **200 ms**.
- Open rail: x 0 to 224, y 0 to window bottom (full height, covering the wordmark spot and the page's left edge), colour `--frame`, only the right corners rounded (28), `--sh-3`. The page below does **not** move.
- Icons do not move by even 1 px.
- The active circle stretches into a capsule: left 8, width 208 (to x 216), height 40. Hover uses the same capsule shape in `--hover`.
- Labels start at x 56, 13.5; fade opacity 0 → 1 during the opening. The wordmark sits at (56, 14) inside the open rail.
- Bottom labels: "Light theme" or "Dark theme" (the current one), "Settings", and the real account name; `caret-up-down` 16 at x 200 beside the name.
- Pin button: `push-pin` 18, centre (200, 22), `--muted`, 32 target.
- **Open now** list, only when pages are open: label "OPEN NOW" (small caps, `--faint`) at x 18, text baseline y 322. Rows centred at y 352, 392, 432… (40 apart): platform logo tile 20 at x 18, name at x 56 (13.5 / 500), number of open pages right-aligned at x 204 (12, `--muted`). Click = go to that page. Show at most 5; more scroll.
- Close: pointer leaves x > 224 → wait **300 ms** → close in **160 ms**. Coming back within the wait cancels closing. Esc closes at once. Never close while a menu opened from the rail is showing.
- Keyboard: Tab into the rail opens it; arrow keys move; Enter opens.

## 5. Feature 3: pin
- Pin button, title toggle or Ctrl+B. Pinned: rail stays 224, **no shadow**, and the white panel starts at x 224 instead of 56 (200 ms). Pin icon becomes filled `--ink` on a #E4E7EB circle 36.
- The search bar stays centred on the **window**, so it does not move. The column is recalculated: centred on the window if it clears the panel's left edge by 24, otherwise centred in the panel (at 1536 wide: 6 columns, x 260 to 1492). Use fewer columns if needed. Header buttons and the clipped card move with the column.
- Remember pinned state after restart.

## 6. Rail over a live website (important)
A `WebContentsView` or `BrowserView` paints **above** the app's HTML, so an HTML rail would open hidden behind a website.
- If STEP 0 found `WebContentsView`: draw the rail in its own `WebContentsView`, added **last** to `win.contentView` so it is on top, with a transparent background (`setBackgroundColor('#00000000')`). Bounds at rest: `x 0, y 44, width 56, height = window height − 44` (the title strip, its toggle and wordmark stay in the main window). Bounds while open: `x 0, y 0, width 256 (224 + 32 shadow), height = window height`; the rail view then draws the toggle, pin and wordmark itself. Set the open bounds before the animation starts and the rest bounds after it ends.
- Account picker, theme switch and settings open in the **main window**, not inside this view: close the rail (unless pinned), then open them.
- Do **not** resize the website view on hover; that makes the page jump.
- If STEP 0 found `<webview>` or `BrowserView`, stop and propose how before writing code.
- Pinned: move the website view so it starts at x 224.
