# Decisions Log (`DECISIONS_LOG.md`)

Records `[A]` (delegated) decisions with method, candidates, and evidence.

| Date | Section ID | Decision | Evidence |
|---|---|---|---|
| 2026-12-08 | E-20 / 9.7 | Keep direct TLS ID token validation without adding third-party `jose` dependency; trust direct HTTPS response from Google token endpoint + PKCE `code_verifier` + constant-time `nonce`/`state`/`iss`/`aud`/`exp` checks. | `src/main/oauth/id-token.js`, `tests/unit/oauth.test.js` (`LG-U04`) |
| 2026-12-08 | E-21 / 4.4 | Ship Option A (`Ctrl+Alt+Backspace` for R1 split toggle, `Ctrl+Shift+Backspace` for R2 tab toggle) tagged "Proposed" in Settings > Shortcuts; avoided `Ctrl+Alt+Tab` (Windows reserved) and `Alt+Left` (Chromium back). | `src/shared/shortcut-registry.js`, `tests/unit/shortcuts-and-stages.test.js` |
| 2026-12-08 | E-23 / 4.5 | Stage layout allows up to 4 splits per stage (`DEFAULT_MIN_PANE_WIDTH=250`), always rests on exact whole stage bounds, pins last stage flush right, and snaps instantly without transition animation. | `src/shared/stage-layout.js`, `tests/shell-e2e/login-and-shortcuts.test.js` |
