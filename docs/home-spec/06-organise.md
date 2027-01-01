# 06 Organise (features 17 to 20)

Picture: `deskhub-home-states.svg` panels 17 to 20.

## 17. Card menu
- Open with the `dots-three` button or right-click (also the keyboard Menu key, Shift+F10).
- Menu: 220 × 224, radius card, white, 1 px `--border-strong`, `--sh-2`, at the button or pointer, flipped to stay 8 inside the window.
- Rows 32 high, 208 wide, inset 6, radius tile; icon 16 at x 24 (centre), label 13 / 500 at x 42, key 12 `--faint` right edge 202. Tops: 8, 40, 72, 104, 136, then a hair line at 174, then 182.

| Row | Icon | Key | Does |
|---|---|---|---|
| Open | arrow-up-right | ↵ | opens it |
| Open beside | columns | B | adds it as a pane next to the current page |
| Open as… | caret-up-down | A | account list (feature 11) |
| Move to category | folder | › | side list of categories |
| Rename | pencil-simple | F2 | name becomes a field; Enter saves, Esc cancels |
| Remove (red) | trash | Del | feature 20 |

Arrows move, Enter chooses, Esc closes, click outside closes.

## 18. Add a platform
- Dialog 416 × 324, radius page, white, 1 px `--border-strong`, `--sh-2`, centred on the window. No dark backdrop. Focus stays inside it.
- "Add a platform" 18 / 600 at (24, baseline 38). X at right 28, y 32. **No Cancel button.**
- "Web address" 12 / 500 `--muted`, baseline 70. Field (24, 78), 368 × 40, radius control, 14; focused: 1.5 px `--sky`.
- "Name (optional)" baseline 142. Field (24, 150), `--soft`; its grey text shows the guessed name.
- "Category" baseline 214. Chips 30 high at y 222, 6 apart, ending with "+ New". Wrap to a second line and grow the dialog if needed.
- Button (24, 264), 368 × 36, ink: "Add to {category}". Disabled until the address is valid.
- Bottom padding 24.
- Accept "notion.so" and add `https://`. Refuse other schemes (`file:`, `javascript:`, `data:`): "Enter a web address."
- Enter submits. Esc or X closes. A duplicate shows "Already added".

## 19. Your own categories
- "+ New category": turns into a field in place (108 × 32, 1.5 px `--sky`), with "↵ to save" after it. Enter saves, Esc cancels, empty cancels. Up to 24 characters; names must differ.
- Right-click a tab: menu 220 × 152 with Rename (F2), Move left, Move right, a hair line, Delete category (red).
- Deleting a category **keeps its cards**; they remain under All. "All" cannot be renamed, moved or deleted.
- Move a card: its menu, or drag it onto a tab (the tab gets `--soft` while hovered).
- A card belongs to one category. Migrate existing groupings; do not lose any.

## 20. Remove safely
- The card itself turns into the question: 1.5 px `--red` border; "Remove {name}?" 15 / 600 centred, baseline 44; "Only the card goes." 12 `--muted`, baseline 65; "Keep" (16, 92, 76 × 36, soft); "Remove" (100, 92, 76 × 36, red, white text). Focus starts on Keep. Esc = Keep.
- After Remove: the card leaves (160 ms), others close the gap (240 ms), and the search bar shows the undo state for 6 s (`04-search-bar.md`). Ctrl+Z or Undo puts it back in the same cell and category.
- Removing only removes the card. It does **not** sign out, delete cookies or delete chats.
- Several selected cards: one bar action, one undo for all.
