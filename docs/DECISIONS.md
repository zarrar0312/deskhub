# Decisions Log — DeskHub Phase 1

All pre-authorizations and defaults applied during the autonomous Phase 1 run (2026-12-29).

| ID | Date | Decision / Default Applied | Reason / Source |
|---|---|---|---|
| SPEC-LOC | 2026-12-29 | Copied the 21 owner-attached spec files verbatim from `C:\Users\ASUS\AppData\Local\Temp\` to `docs\spec\` | Owner attached all 21 `.md` files and requested full autonomous execution; `00-index.md` §2 specifies `docs\spec\` |
| C-07 | 2026-12-29 | Palette in `03-color-and-theme-tokens.md` §3 approved and applied | Owner pre-authorization |
| C-08 | 2026-12-29 | Label on accent fills: `#0A0A0A` in both themes (7.09:1 contrast) | Owner pre-authorization |
| C-09 | 2026-12-29 | Danger / unread red hex: `#E5484D` | Spec `03` PROPOSED applied |
| C-10 | 2026-12-29 | Light-theme accent text & focus ring: `#1565C0` (5.75:1 contrast on `#FFFFFF`) | Owner pre-authorization |
| T-05, T-06 | 2026-12-29 | Line heights and letter spacing per `04` §3 | Spec `04` PROPOSED applied |
| T-07 | 2026-12-29 | Install `@fontsource-variable/inter@6.0.1` (`OFL-1.1`) | Owner pre-authorization |
| S-05..S-07, S-09, S-10 | 2026-12-29 | 1px borders, elevation levels, 28/32/40 heights, 32x32 hit area, z-index scale per `05` | Spec `05` PROPOSED applied |
| S-08 | 2026-12-29 | Keep measured Home top bar height (`60px`, non-Home `52px`) | Owner pre-authorization ("keep the measured top bar height") |
| I-02 | 2026-12-29 | Icon sizes `16`, `20`, `24` px | Spec `06` LOCKED/PROPOSED |
| I-03 | 2026-12-29 | Phosphor `regular` weight at `20px` default; comparison sheet saved in `docs\qa\icon-weights\` | Owner pre-authorization |
| I-04, I-07 | 2026-12-29 | `currentColor` icons; install `@phosphor-icons/react@2.1.10` (`MIT`) | Owner pre-authorization |
| M-06..M-10 | 2026-12-29 | Carousel 240ms, scrim 200/160ms, pill 200ms, dropdown 160/120ms, reduced motion rules | Spec `07` PROPOSED applied |
| M-11 | 2026-12-29 | Plain CSS transitions only; no animation library | Owner pre-authorization |
| TB-06..TB-08, TB-10 | 2026-12-29 | 32x32 icon buttons, 8px gap, 16px right pad, 700ms min refresh spin | Spec `08` PROPOSED applied |
| TB-09 | 2026-12-29 | No tooltips on icon-only buttons (`aria-label` only) | Owner pre-authorization |
| N-09, N-11..N-17 | 2026-12-29 | Panel `clamp(400px, 40vw, 640px)`, close X/Esc/scrim, read after 1000ms, badge hidden at 0 / `99+`, opens first unread, no wrap, no autoplay | Spec `09` PROPOSED applied |
| P-06..P-14 | 2026-12-29 | Avatar 32px, grow left, max 220px, focus expand, 80/150ms intent, marquee 40px/s after 500ms / 32px gap, reduced motion fade mask, fallback initial on `--bg-raised-2`, stays expanded while dropdown open | Spec `10` PROPOSED applied |
| DD-11..DD-17 | 2026-12-29 | Width 360px, no close X, current account repeated with Check, text-only Light/Dark radio segmented control, `aria-disabled` 50% opacity Profile button, 160/120ms motion, ellipsis in dropdown | Owner pre-authorization |
| TH-03..TH-08 | 2026-12-29 | `data-theme` on `<html>`, persisted in JSON settings store, first launch follows Windows app mode once then persists, no System option, instant switch, sync `nativeTheme.themeSource` | Owner pre-authorization |
| A-01..A-05 | 2026-12-29 | WCAG 2.2 AA, 2px `--accent-text` focus ring offset 2px, 32x32 target, reduced motion, forced colors | Spec `13` PROPOSED applied |
| SEC-01..SEC-06 | 2026-12-29 | AES-256-GCM envelope with `safeStorage`-wrapped data key, SHA-256 integrity only, no passwords, Electron hardening enforced, SQLite left unencrypted for now | Spec `14` PROPOSED/OPEN default applied |
| DATA-03..DATA-08 | 2026-12-29 | Configurable HTTPS endpoint with local fixtures when unset; no local-event notifications; launch+3s/Refresh/6h; cache max 100; 10s timeout + backoff; silent failure UX | Owner pre-authorization |
| A-13..A-18 | 2026-12-29 | Encrypted SessionVault multi-account; switching; Log out current account only (activates next or signed-out); no confirmation; local 256x256 PNG avatar; cached profile offline | Owner pre-authorization |
| SEARCH-BAR | 2026-12-29 | Out-of-scope UI kept untouched: search bar (`PrecisionSearchBar.jsx`), sidebar, hero banner, platform grid, window frame | Hard prohibition in prompt & `01` §3 |
| C-07-ADJ | 2026-12-29 | Light `--text-muted` adjusted from `#737373` to `#6E6E6E` in `tokens.css` & `scripts/contrast-check.mjs` | `#737373` on `#F5F5F5` (`--bg-raised-2`) measured `4.35:1` (`< 4.5:1` WCAG 2.2 AA). `#6E6E6E` passes all 30 pairs (`5.10:1` base, `4.89:1` raised, `4.68:1` raised-2). |
| TOKEN-SCOPE | 2026-12-29 | Additive tokens in `:root` + `[data-p1]` scope for colliding legacy names (`--border-strong`, `--text-muted`, `--accent`, `--danger`, `--scrim`, `--space-5: 20px`, `--space-6: 24px`, `--radius-card: 12px`) | Preserves out-of-scope legacy screens (`home.css`, `settings.css`, `ai-workspace.css`, `management-page.css`) identically while guaranteeing exact spec values inside Phase 1 components. |
| NO-GIT | 2026-12-29 | No git commit, push, merge, or publish during this autonomous run | Hard prohibition in prompt |
