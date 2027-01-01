# 07 Real platform logos

Rule: **every website shows its real logo. No letters, no hand-drawn copies, never redraw or recolour a logo.**
Local tools (Local Chat, Local Work, Models) use line icons.

## A. Built-in platforms: already in this folder
`assets/platforms/` has SVG logos and `registry.json` (host → file) for ChatGPT, Claude, Gemini, DeepSeek, Grok, Kimi, Perplexity, chess.com, Notion.
Source: `@lobehub/icons-static-svg` 1.107.0 (MIT, as declared in the package) and Simple Icons for chess.com (CC0).
The licences cover the files. The logos remain their owners' trademarks; before selling or publishing the app, the owner should read each company's brand rules.
If today's app already shows a newer official icon for a platform, ask before replacing it.
Match a host exactly, or with a leading `www.` removed.

## B. Platforms the user adds: import automatically
Do this in the main process, in this order. Stop at the first good image.
1. Host in `registry.json` → use the bundled file.
2. Cached file in `userData/platform-icons/<host>.*` → use it.
3. Fetch the page with a separate session that has no cookies: `session.fromPartition('icon-fetch').fetch(url)`. Read `<link rel="icon">`, `rel="shortcut icon"`, `rel="apple-touch-icon"` and the icons inside `<link rel="manifest">`. Resolve relative addresses.
4. Try them best first: SVG, then the largest PNG (64 px or more), then any other.
5. Try `https://<host>/favicon.ico`.
6. Later, when the user first opens the site, listen to `webContents.on('page-favicon-updated', (e, favicons) => …)` — the same icon a Chrome tab shows — and use it if steps 3–5 failed or gave something smaller than 64 px.
7. Nothing at all → `assets/icons/globe-simple.svg`. Never a letter.

Accept only if: `https` (also after any redirect), the host is public (refuse localhost and private network addresses), response is an image, 1 MB or less, and it displays. Show platform logos (bundled and downloaded) only through `<img>`; never paste downloaded SVG into the page's HTML. The interface icons in `assets/icons/` are different: they use `currentColor`, so put those inline. Timeout 5 s per request. Never block the card: show the globe first and swap.
**Never** use a third-party favicon service (it would tell that service every site the user adds).
Refresh a cached icon at most every 30 days. Delete it when the card is removed.

## C. How it sits in the tile
Tile 36 × 36, logo 20 × 20, centred, `object-fit: contain`. Tile 48 (paste popup) logo 27. Tile 28 (list) logo 16. Tile 24 logo 16. Tile 20 logo 13. Tile 18 logo 12.
If a fetched logo is almost white and disappears, put the tile fill at `--ink` for that one card and say so.
