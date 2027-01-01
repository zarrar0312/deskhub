# 08 Acceptance tests

Write PASS or FAIL for each line of the current step, with proof. Do not skip a line.
For looks: screenshot at 1536 × 816, put it over `reference/deskhub-home.svg` at 50% opacity, and report anything off by more than 1 px.

## Step 1
- [ ] Every colour, radius, time and size comes from the tokens file.
- [ ] Inter loads from disk with the network off.
- [ ] Smooth corners show, or the fallback is used and reported.

## Steps 2–3 (rail)
- [ ] Rail 56, title 44, panel x 56–1528, y 44–808.
- [ ] Icon centres y 72, 120, 168, 216, 264; bottom 698, 746, 794.
- [ ] Moving the pointer quickly across the rail does not open it (under 120 ms).
- [ ] Open width 224, full height; icons move 0 px; page does not move.
- [ ] Closes 300 ms after leaving; returning cancels.
- [ ] Ctrl+B pins; page starts at 224; state survives restart.
- [ ] Rail is visible above an open website page.
- [ ] Every old sidebar destination still works.

## Steps 4–6 (page and cards)
- [ ] Column 152–1384; cards 192 × 144; gaps 16; rows at y 440 and 600.
- [ ] Top row 608 / 400 / 192 at y 176, height 192.
- [ ] Real platforms and accounts shown; no sample data in the code.
- [ ] Long names cut with an ellipsis, no overlap.
- [ ] Real logos on all built-ins; an added site gets its logo; a site without one gets the globe.
- [ ] Number keys open cards, but not while typing.
- [ ] List view and second page work; choice is remembered.
- [ ] 912 × 600, 100%, 125%, 150%: nothing overlaps.

## Steps 7, 8 and 10 (search)
- [ ] Bar centre within 1 px of window centre, rail open, closed and pinned.
- [ ] 560 × 56 before, during and after focus.
- [ ] No blue, glow or outline on the bar.
- [ ] Hold Backspace and paste: the caret never trails the text.
- [ ] Hindi typing works.
- [ ] Esc, second Esc, X, Ctrl+K work.
- [ ] A one-letter typo of "Perplexity" finds it; clearing restores the order.
- [ ] Ask once never sends a question by itself.
- [ ] Selecting 2 cards shows the actions; undo returns a removed card to its old cell.

## Step 9 (organise)
- [ ] Every menu row works by mouse and by key.
- [ ] Add rejects `javascript:` and duplicates.
- [ ] Deleting a category keeps its cards.
- [ ] Removing a card keeps the account signed in.

## Steps 11–12 (smart moves)
- [ ] Wheel over a chip changes one account per notch and does not scroll the page.
- [ ] Ctrl+V in a text field pastes normally.
- [ ] Drop on card centre pairs; drop on a gap reorders; Esc cancels.
- [ ] Peek waits 500 ms, never for unopened or Guest; switch off deletes pictures.
- [ ] Rewind restores an earlier pair of pages.
- [ ] With reduced motion on, nothing moves.
- [ ] 60 fps in the Performance panel while moving over the grid and dragging.

## Step 13
- [ ] All lines above again.
- [ ] Every feature that existed before this branch still works: list them and test each.
- [ ] No console errors. Nothing new is sent over the network except sites the user opens or adds.
