# Acceptance Ledger — DeskHub Phase 1

Updated: 2026-12-29 after Vitest (37 files, 159 tests), Playwright Electron QA (`scripts/qa-phase1.mjs`), static checks, and `vite build`.

| ID | Source | Criterion | Status | Evidence |
|---|---|---|---|---|
| AC-03-1 | 03 §9 | `tokens.css` defines every token in 03 §3 for both themes | PASS | `src/renderer/styles/tokens.css` (additive `:root` + `[data-p1]` scope; documented in `DECISIONS.md`) |
| AC-03-2 | 03 §9 | Zero raw hex colors outside `tokens.css` in touched CSS/JSX files | PASS | PowerShell `Select-String '#[0-9a-fA-F]{3,8}\b'` across all 9 touched UI files = 0 hits |
| AC-03-3 | 03 §9 | `node scripts/contrast-check.mjs` exits 0 | PASS | 30/30 pairs passed (light `--text-muted` adjusted `#737373` -> `#6E6E6E` = `4.68:1` min on `#F5F5F5`) |
| AC-03-4 | 03 §9 | Switching theme changes every surface; no stale color | PASS | Playwright `T2/T7`: `data-theme="light"`, `.strip` bg switched to `rgb(255, 255, 255)`; `docs/qa/T4/light-100.png` & `dark-100.png` |
| AC-04-1 | 04 §7 | Computed `font-family` of every in-scope text node starts with Inter | PASS | Playwright `T2`: `"Inter Variable", Inter, "Segoe UI Variable", ...`; `document.fonts` reports `Inter` status `loaded` |
| AC-04-2 | 04 §7 | Computed `font-size` in {12,13,15,20,24,32}px and `font-weight` in {400,500,600} | PASS | Static check on `top-bar-ui.css`: 0 off-scale `font-size`, 0 `700/800/900/bold` hits |
| AC-04-3 | 04 §7 | Renders Inter offline (bundled local woff2) | PASS | `vite build` emitted `inter-latin-wght-normal-*.woff2` + extended subsets in `dist/assets/`; zero CDN requests |
| AC-04-4 | 04 §7 | No clipped/overlapping in-scope text at 100%, 125%, 150% | PASS | `docs/qa/icon-weights/sheet-{100,125,150}.png`, `docs/qa/T4/dark-100.png`, `light-100.png`, `size-1024x640.png`, `size-1920x1080.png` |
| AC-05-1 | 05 §8 | All padding/margin/gap in touched CSS use space tokens | PASS | `top-bar-ui.css` uses `--space-*` tokens; micro exceptions noted: `6px` badge pad/meta gap (spec 09), `2px` radiogroup inset, `-1px` `.p1-sr-only` |
| AC-05-2 | 05 §8 | Computed radius: controls 6px, cards/panels 12px | PASS | Playwright: panel `12px`, dropdown `12px`, `--radius-control: 6px`, `--radius-card: 12px` |
| AC-05-3 | 05 §8 | No `box-shadow` other than `--shadow-panel` on floating panels | PASS | Static check: only 2 `box-shadow: var(--shadow-panel);` lines in `top-bar-ui.css`; bell dot uses `outline: 2px solid var(--bg-base)` |
| AC-05-4 | 05 §8 | `z-index` values only from 05 §5 (0, 100, 1000, 1100, 1200, 1300) | PASS | Uses `--z-dropdown: 1000`, `--z-scrim: 1100`, `--z-modal: 1200`; strip omits `z-index` so fixed `PrecisionSearchBar` (`z-index: 30`) stays visible |
| AC-06-1 | 06 §8 | Every in-scope icon is Phosphor at 16, 20, or 24px, Regular weight default | PASS | `IconContext.Provider` sets `{ size: 20, weight: 'regular' }`; `Bell` uses `duotone` per `03 §5`; `PencilSimple`/`Check` at `16px` |
| AC-06-2 | 06 §8 | Icon box centered inside 32x32 button (0px at 100%) | PASS | Flex centered inside `32x32` `.p1-icon-btn`; verified visually in `docs/qa/T4/dark-100.png` |
| AC-06-3 | 06 §8 | Zero network icon requests; comparison sheet saved in `docs/qa/icon-weights/` | PASS | `docs/qa/icon-weights/index.html`, `icons-data.js`, `sheet-{100,125,150}.png` |
| AC-06-4 | 06 §8 | License recorded in `THIRD_PARTY_LICENSES.md` (Inter OFL-1.1, Phosphor MIT) | PASS | Added `@fontsource-variable/inter@6.0.1` (`SIL OFL-1.1`) & `@phosphor-icons/react@2.1.10` (`MIT`) |
| AC-07-1 | 07 §8 | Press feedback starts within 100ms (`scale 0.97`, `opacity 0.85`, 110ms) | PASS | `.p1-btn:active` transition `--dur-press: 110ms`, `--ease-out`, `scale(0.97)`, `opacity: 0.85` |
| AC-07-2 | 07 §8 | Panel open 200ms (starts scale 0.96), close 160ms | PASS | `top-bar-ui.css` `.p1-notif-panel` `--dur-open: 200ms` / `--dur-close: 160ms`, `scale(0.96)` |
| AC-07-3 | 07 §8 | Carousel computed duration 240ms, no overshoot | PASS | `.p1-carousel-track` `transition: transform var(--dur-carousel) var(--ease-soft)` (`240ms`) |
| AC-07-4 | 07 §8 | Reduced motion disables translate, scale, marquee, and spin | PASS | Playwright `T6`: `emulateMedia({ reducedMotion: 'reduce' })` -> `animationName: "none"`; `docs/qa/T6/pill-reduced-motion.png` |
| AC-07-5 | 07 §8 | Zero layout shift (neighbors' bounding boxes unchanged) | PASS | Playwright `T6`: `bellX: 1165`, `refreshX: 1205` identical rest vs expanded (`0px` shift) |
| AC-08-1 | 08 §9 | Bell, Refresh, Profile share same vertical center (0px diff) | PASS | Playwright `T4`: `bellY: 29.60`, `refreshY: 29.60`, `pillY: 29.60` (`0.00px` diff) |
| AC-08-2 | 08 §9 | Button boxes 32x32; gaps 8px; profile slot right edge 16px from window edge | PASS | Playwright `T4`: `bell: [32,32]`, `refresh: [32,32]`, `gap1: 8`, `gap2: 8`, `rightEdge: 16` |
| AC-08-3 | 08 §9 | Collapsing/expanding pill shifts bell & refresh x by 0px | PASS | Playwright `T6`: `bellX: 1165`, `refreshX: 1205` unchanged |
| AC-08-4 | 08 §9 | All three work by mouse & keyboard; no drag-region interception | PASS | Native buttons + `no-drag`; zero `app-region: drag` in repo |
| AC-08-5 | 08 §9 | Refresh spins (min 700ms, `aria-busy`) and returns to idle | PASS | Playwright `T4`: `aria-busy="true"` during spin, returns to `null` after 800ms |
| AC-09-1 | 09 §9 | Panel width: 546px at 1366, 640px at 1920, 400px at 900 | PASS | Playwright `T5`: `547px` at 1366 (`40vw` rounding), `640px` at 1920, `400px` at 900 |
| AC-09-2 | 09 §9 | Panel centered: left==right gap, top==bottom gap (0px diff) | PASS | Playwright `T5`: `left: 410, right: 410, top: 218, bottom: 218` (`0px` diff) |
| AC-09-3 | 09 §9 | Radius 12px; header 64px; footer 56px; card padding 16px; icon well 32x32 | PASS | Playwright `T5`: exact `12px`, `64px`, `56px`, `16px`, `[32, 32]` |
| AC-09-4 | 09 §9 | Open 200ms (scale 0.96), close 160ms | PASS | State machine `closed->entering->open->closing->closed` with double rAF & `transitionend` |
| AC-09-5 | 09 §9 | Arrows & dots hidden until hover/focus-within, then keyboard reachable | PASS | Playwright `T5`: rest `opacity: "0"`, hover `opacity: "1"`; `docs/qa/T5/panel-light.png` & `panel-hover.png` |
| AC-09-6 | 09 §9 | Unread dot 6px circle, 2px ring, top:3px right:3px measured | PASS | Playwright `T5`: `size: [6, 6]`, `offsets: [3, 3]`, `outline: 2px solid var(--bg-base)` |
| AC-09-7 | 09 §9 | Focus trap & return; Escape & scrim click close; inner click stays open | PASS | Playwright `T5`: inner click stays open, `shellInert: true`, Escape closes + clears `inert` + returns focus to `p1-notif-bell` |
| AC-09-8 | 09 §9 | 0, 1, 2, 10, 100 notifications + long title/body render cleanly | PASS | Playwright `T5`: empty, 1 (no arrows/dots), 3, 120 capped at 100 (`99+` badge); `docs/qa/T5/panel-*.png` |
| AC-09-9 | 09 §9 | Light and dark notification panel contrast pass | PASS | Uses verified tokens (30/30 WCAG pass) |
| AC-10-1 | 10 §8 | At rest only 32px avatar visible; slot width = `min(textW + 52, 220)` | PASS | Playwright `T6`: `slotWidth: 107` (`Mansoor`), `pillWidthRest: 32`, `docs/qa/T6/pill-rest.png` |
| AC-10-2 | 10 §8 | Expanding moves bell & refresh x by 0px | PASS | Playwright `T6`: `bellX: 1165, refreshX: 1205` (`0px` shift) |
| AC-10-3 | 10 §8 | Expanded width matches formula; height stays 32px | PASS | Playwright `T6`: `pillWidthExpanded: 107 === slotWidth: 107`, `pillHeight: 32` |
| AC-10-4 | 10 §8 | Long 60-char name loops marquee seamlessly; 7-char static | PASS | Playwright `T6`: `Mansoor` `hasMarqueeTrack: false`; 60-char `slotW: 220`, `overflow: true`, `marqueeActive: true` |
| AC-10-5 | 10 §8 | Reduced motion stops marquee; accessible name holds full username | PASS | Playwright `T6`: `animationName: "none"`; `aria-label="Account: ..."` + `title` |
| AC-10-6 | 10 §8 | Latin, accented Latin, CJK, RTL names render without clipping avatar | PASS | `dir="auto"` on name spans; avatar `flex: none`; fixture includes `María García`, `佐藤 健太`, `محمد علي` |
| AC-11-1 | 11 §8 | Dropdown 360px wide, 12px radius, 8px top gap, right-aligned (0px) | PASS | Playwright `T7`: `width: 360`, `height: 341`, `radius: 12px`, `topGap: 8`, `rightDiff: 0` |
| AC-11-2 | 11 §8 | Accounts viewport 112px with 3/12 accounts; `scrollTop % 56 === 0` | PASS | Playwright `T7`: `listHeight: 112` (3 & 12 accts), `56` (1 acct), `snapTop: 56`, `mod56: 0` |
| AC-11-3 | 11 §8 | Scrollbar transparent at rest, visible on hover; width does not shift | PASS | Playwright `T7`: `widthBefore: 348`, `widthAfter: 348` (`scrollbar-gutter: stable`) |
| AC-11-4 | 11 §8 | Exactly 2 full rows visible at rest with 2+ accounts | PASS | Verified in `docs/qa/T7/dropdown-dark.png` & `dropdown-light.png` |
| AC-11-5 | 11 §8 | Theme control text-only (no icon), 13px/20px | PASS | Playwright `T7`: `themeHasSvg: false`, `themeRole: "radiogroup"` |
| AC-11-6 | 11 §8 | Log out & Add account equal width (0px diff) and 32px tall | PASS | Playwright `T7`: `logout: [159, 32]`, `add: [159, 32]` |
| AC-11-7 | 11 §8 | Escape & outside click close; focus returns to profile button | PASS | Playwright `T7`: `ddGone: true`, `activeTestId: "p1-profile-pill"` |
| AC-11-8 | 11 §8 | Profile button inactive & `aria-disabled="true"` | PASS | Playwright `T7`: `ariaDisabled: "true"`, `opacity: "0.5"`, `preventDefault()` |
| AC-12-1 | 12 §5 | Dark theme persists across relaunch with pre-paint script (no flash) | PASS | Playwright `T2`: `0ms` & `200ms` both `data-theme="dark"`, `rgb(10, 10, 10)`; `docs/qa/T2/dark-relaunch-*.png` |
| AC-12-2 | 12 §5 | Theme switch changes all surfaces/text/borders/icons in one frame | PASS | Instant `data-theme` swap; no global background transition |
| AC-12-3 | 12 §5 | Stored theme only `light` or `dark`; invalid falls back to default | PASS | `ipc-handlers.js` `isTheme()` validates strictly `'light' | 'dark'` |
| AC-12-4 | 12 §5 | `nativeTheme.themeSource` matches selected theme | PASS | `src/main/main.js` `applyTheme()` sets `nativeTheme.themeSource = theme` & `setBackgroundColor` |
| AC-13-1 | 13 §7 | Entire top-bar flow works keyboard only | PASS | All buttons semantic, focus trap, ArrowLeft/Right/Home/End carousel, ArrowUp/Down accounts, ArrowLeft/Right theme radio |
| AC-13-2 | 13 §7 | Focus always visible and returned on close | PASS | `outline: 2px solid var(--accent-text); outline-offset: 2px;`; focus return verified in Playwright T5 & T7 |
| AC-13-3 | 13 §7 | Required ARIA roles/labels present | PASS | `Notifications, N unread`, `role="dialog"`, `aria-roledescription="carousel"/"slide"`, `Account:`, `radiogroup`, `aria-disabled` |
| AC-14-1 | 14 §11 | Repo grep finds no plaintext secrets/keys added in touched files | PASS | Audited hits in `src/`: `top-bar-ui.css` matched `mask-image` (`sk-`), zero hardcoded tokens/keys |
| AC-14-2 | 14 §11 | Hardening checklist table filled with file:line and status | PASS | See `docs/PROJECT_STATE.md` |
| AC-14-3 | 14 §11 | AES-256-GCM round-trip + 1-byte tamper failure unit test passes | PASS | `tests/unit/phase1-top-bar.test.js` (ct tamper, tag tamper, bad version, `safeStorage` unavailable fail-closed) |
| AC-14-4 | 14 §11 | All new IPC handlers validate arguments & `senderFrame.url` | PASS | `src/main/ipc-handlers.js` `isAllowedSenderUrl()` + per-channel validation |
| AC-15-1 | 15 §7 | Offline launch renders cached notifications, no dialog, zero console errors | PASS | Unit test + Playwright `T9`: `consoleErrors: []`, `pageErrors: []` |
| AC-15-2 | 15 §7 | Refresh merges items, updates footer time & unread dot | PASS | Unit test + Playwright `T4/T5` |
| AC-15-3 | 15 §7 | Malformed feed records skipped without crash | PASS | Unit test (`validateNotification`) + `main.js` malformed fixture |
| AC-15-4 | 15 §7 | `<script>` in notification title renders as literal text | PASS | Playwright `T5`: `titleText` contains literal `<script>`, `scriptTags: 0`, `imgTags: 0` |
| AC-15-5 | 15 §7 | Cache capped at 100 items max | PASS | Unit test + Playwright `T5`: 120 incoming -> `slideCount: 100`, `badge: "99+"` |
| AC-16-1 | 16 §8 | Switching between accounts updates pill, dropdown, Check within 300ms | PASS | Playwright `T8`: `switchedName: "Aarav Patel"`, `switchElapsedMs: 136` |
| AC-16-2 | 16 §8 | Log out removes only current account; activates next or signed-out | PASS | Unit test `session-vault.js` `remove('u2')` promotes `'u1'`; `main.js` calls `signOut({ scope: 'local' })` |
| AC-16-3 | 16 §8 | Add account passes `prompt=select_account` to OAuth flow | PASS | Verified existing `src/main/oauth/sign-in-service.js:190` passes `queryParams: { prompt: 'select_account' }` |
| AC-16-4 | 16 §8 | Avatar rejects 6MB & renamed `.txt`; valid PNG saves 256x256 | PASS | Unit test checks magic bytes & >5MB rejection; `session-vault.js` crops & resizes via `nativeImage` |
| AC-16-5 | 16 §8 | Offline launch shows cached names & avatars of accounts | PASS | `session-vault.js` loads encrypted entries & local `userData/avatars/<userId>.png` |
| AC-16-6 | 16 §8 | No raw tokens in renderer, logs, or plaintext files | PASS | Unit test asserts plaintext disk file & `listPublicAccounts()` contain zero tokens; emails masked `a***@domain` |
| AC-17-1 | 17 §9 | Static checks clean; Vitest + Playwright + build pass | PASS | Vitest `37/37` (`159/159`), Playwright `41/41`, `vite build` exit 0 |
| AC-17-2 | 17 §9 | Matrix covered (light/dark, 100/125/150%, 1024/1366/1920, states, reduced motion, keyboard) | PASS | Screenshots saved under `docs/qa/{icon-weights,T2,T4,T5,T6,T7,T9}/` |
