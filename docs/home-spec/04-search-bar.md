# 04 Search bar (features 4 to 8)

Pictures: `deskhub-rail-and-search.svg` panels 4 to 8. Only one fixed size. **It never enlarges.**

## Box
- Centred on the **window**: `left: 50%; transform: translateX(-50%)` on the window, not on the content column. Top 60. 560 × 56. Radius large (24, fallback 18).
- Width = `min(560, 90% of window, 2 × min(centre − leftObstacle, rightObstacle − centre) − 32)`, at least 300. centre = window centre; leftObstacle = the panel's left edge; rightObstacle = the left edge of the bell's click target.
- Rest: `--soft`, 1 px `--border-soft`. Focus: white, 1 px `--border-strong`, `--sh-1`. Nothing else changes: no outline, glow, blue, size or text-size change.
- `aria-label="Search"`. The word "Search" is not shown.

## Inside
- Magnifier `assets/icons/search.svg` 20, stroke 1.75, `--muted`, left 16.
- Text starts at left 48 (16 + 20 + 12). 16 / 400 `--ink`.
- Right padding 16. Caret: 1.5 px × 20, `--ink` (never coloured).
- Icon, text and X share one centre line. Pointer: I-beam.

## Feature 4: the typing examples
Cycle "Claude" → "ChatGPT" → "Press Ctrl+K" → repeat. Type 70 ms a letter, hold 1800 ms, delete 35 ms, gap 400 ms. `--placeholder`.
Stops as soon as the field is focused or has text. Paused when the window is hidden. Screen readers do not read it.

## Feature 5: typing feel
- Newest letter: opacity 0 → 1 and translateY 3 → 0 in 130 ms, `cubic-bezier(0.23, 1, 0.32, 1)`. Never delay input.
- Caret glides 100 ms with `transform`. It must never trail: each change cancels the running glide and starts from where it is. No queue.
- If changes come less than 100 ms apart (held Backspace, fast typing, key repeat), or on Ctrl+Backspace, select-all delete or paste: no glide; the caret is at the text end in the same frame. Glide returns after a 100 ms pause.
- Deleted letters vanish at once.
- A native input cannot animate letters: use an input with a pixel-matched mirror layer. Paste, selection, long-text scroll and Hindi / IME composition must work (no animation while composing). If it drifts more than 1 px or breaks IME, STOP, report, and use the native caret and text.
- Selection: soft neutral grey.
- **X:** only when there is text. `x` 16, `--faint`, 32 target, centre 24 from the right edge. Hover #4B5563 (120 ms). Click: opacity 1 → .4 → 1 in 100 ms, clear, keep focus.
- Esc once clears; Esc again (or once when empty) leaves. Ctrl+K focuses and selects the text.
- Text stays until the chosen page loads, X, or Esc.

## Loader
The owner designs the morph animation himself. Make only an empty component `SearchLoader({ loading })`. No spinner, no library.

## Feature 6: typing filters the page
- No dropdown. The cards themselves react.
- Match order: exact, starts with, a later word starts with, typo (1 edit for 4–7 letters, 2 for 8 or more), then most used (local counts only). No AI, no network.
- Best match moves to the first cell with a 1.5 px `--sky` border. Other matches follow at full strength. Non-matches stay after them at **28% opacity** and are not clickable. Move with transform, 160 ms.
- Search covers all categories, whatever tab is on. Top row and tabs do not change.
- Enter opens the ringed card. Down or Tab moves to the cards; arrows move between matches.
- No match: every card 28%, and one line under the bar, baseline 136, centred, 13 `--muted`: `No match for "…". Ctrl Enter asks your AIs.`
- Clearing restores the exact earlier order and opacity.
- If the search that exists today already returns other things (history, settings, local models), keep them and ask where they should show.

## Feature 7: Ask once
- When the text has a space (it looks like a question), show on the right: two logo tiles 24 (left 394 and 424, top 16), keycap "Ctrl ↵" (46 × 20, left 458, top 18), X at its usual place. Text area ends at 386.
- The two tiles are the AIs that will be asked. Default: the two most used AI platforms. Click a tile to pick another from a small menu. Remember the choice.
- Ctrl+Enter: open both side by side with the existing split-pane engine, each with its card's account.
- Putting the question in the site:
  1. If the site accepts it in the address and does **not** send by itself, use that. Test `https://chatgpt.com/?q=` and `https://www.perplexity.ai/?q=`, **only in a Guest or signed-out session and only with the word `test`**, so nothing is sent from the owner's real accounts. If either one sends the question by itself, do not use it.
  2. Otherwise copy the question to the clipboard, focus the pane, and show a 32 px strip **above** that pane reading "Copied. Press Ctrl+V" (make the website view 32 px shorter while it shows; a website view paints over HTML, so nothing can be laid on top of it). Hide it after the user pastes, or after 8 s.
- **Never** press Enter, click a send button, or inject scripts that type into a website. The user sends.

## Feature 8: the bar shows the next step
The bar keeps its size and place. Only its contents change.

**Selection** (Ctrl+click cards; Shift+click selects a range). Selected card: 1.5 px `--sky` border and a 20 px `--ink` circle with white `check` instead of the number.
Bar (white, `--border-strong`, `--sh-1`): `check` 20 `--sky-text` at left 16 · "2 selected" 16 / 500 at 48 · "Open side by side" (ink, x 256, width 136) · "Move" (soft, x 400, width 64) · "Remove" (soft, red text, x 472, width 76). Buttons 32 high, top 12.
"Open side by side" works for 2 or 3 cards; disabled otherwise. "Move" opens the category list; choosing one moves all selected cards. "Remove" removes them at once with no question, and undo covers it. Esc clears the selection.

**Undo** (after a remove): `trash` 20 at 16 · "{name} removed" (several: "{n} cards removed") 16 at 48 · keycap "Ctrl Z" (48 wide, left 398) · "Undo" (ink, left 456, 92 × 32) · a 2 px `--sky` line from x 24 to 536 at y 52 that shrinks to zero in 6 s. Pointer over the bar pauses it. At zero the removal is final and the search bar returns.

Priority if several apply: undo, then selection, then search.
