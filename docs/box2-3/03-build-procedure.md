# 03. Build Procedure (Stage 0 to Stage 10)

## 3.0 How stages work

- **03-0.1** Stages run strictly in order. A stage starts only after the previous stage's **gate** has passed with evidence in `BUILD-LOG.md`.
- **03-0.2** Each stage has: **Goal**, **Steps**, **Gate** (checks that must all pass), **Log entries** (what must be written), **Report** (what the owner is told).
- **03-0.3** After a passed gate, post a short progress message (07-3.1). Do not wait for a reply unless the stage says "ask owner".
- **03-0.4 Checkpoints.** After each passed gate, create `checkpoints\stage-NN-<name>.zip` containing `src`, `tests`, `scripts`, `assets`, config files and docs, but **not** `tools`, `.cache`, `node_modules`, `dev-data`, `release` or earlier checkpoints. Purpose: a safe point to return to if a later stage breaks something (06-4.5). Keep the last 4; delete older ones. This is a plain folder copy, not Git (Git is a future item; file 09).
- **03-0.5** If a gate fails, apply the debugging procedure (file 06) until it passes or a genuine block is reported. Never advance with a failed gate.
- **03-0.6** Never skip, merge or reorder stages without owner approval.

---

## Stage 0. Pre-flight and orientation

**Goal:** know the machine and the project folder; start the records.
**Steps:**
1. Confirm the project folder path rules (01-1.4) and create the folder layout (01-1.3) for what exists now.
2. Copy Box 1 and Box 2-3 files into `docs\` (read-only copies; never edit them).
3. Run every pre-flight check in 01-1.4; write results.
4. Create `BUILD-LOG.md`, `DECISIONS.md`, `DEPENDENCIES.md`, `README-FOR-OWNER.md` (skeleton).
5. Send the **confirmation message** (07-5.1) and **stop**. Wait for the owner's go-ahead.
**Gate:** all checks recorded; confirmation sent; owner said go.
**Report:** plain summary of the laptop state and any problem found.

## Stage 1. Local toolchain

**Goal:** a working, project-local Node and npm; nothing global.
**Steps:**
1. Look up the current Node LTS (01-5.2), download the Windows zip and checksums from nodejs.org, verify, extract to `tools\node\`.
2. Write `scripts\env.cmd` (01-1.6) and `.npmrc`.
3. Open a fresh command window through `env.cmd`; run version checks for node and npm.
4. Prove isolation: list where npm says its cache and prefix are; confirm both inside `<PROJECT>`.
5. Prove cleanliness: confirm no Node exists outside `tools\node` on the system PATH.
**Gate:** `node --version` and `npm --version` work only through `env.cmd`; cache paths inside project; checksum verified.
**Log:** versions, download URLs, checksum values, evidence of paths.

## Stage 2. Project skeleton ("hello window")

**Goal:** Electron opens a window showing a React "Deskhub" page, from the project folder, built the intended way.
**Steps:**
1. Look up and pin versions (02-1.2): Electron, React, ReactDOM, Vite, Vite React plugin, electron-builder, Vitest, Playwright. Install with exact versions; write `DEPENDENCIES.md`.
2. Review install scripts: list packages that run install or postinstall scripts and what they download (Electron downloads its binary; others?). Record. Do not allow unexplained downloads.
3. Create `package.json` (name `deskhub`, version `0.1.0`, `main` pointing at the main entry, scripts for dev, build, test), `vite.config.js`, the folder layout under `src`.
4. Minimal `main.js` that opens one window with security settings from 02-2.2.1, `preload` with one test function, React page showing "Deskhub" and the exposed test result.
5. `scripts\dev.cmd` runs the interface dev server and Electron together.
6. Run `npm audit`; report findings to the owner in plain words; do **not** run forced fixes (R-DEP-07).
**Gate:** window opens in dev mode; React page renders; bridge test function returns; security settings verified by a unit check that reads the window's creation options; no global installs.
**Report:** "A first blank Deskhub window runs."

## Stage 3. Data layer

**Goal:** the root folder, logger, JSON store, settings and platform registry exist and are tested. No UI yet beyond a debug dump.
**Steps:**
1. `app-paths.js`: dev vs installed root; OneDrive check (02-9).
2. Create folder tree and every `ABOUT-THIS-FOLDER.txt` (Box 1 4.2.3, 4.4.5).
3. `json-store.js`: atomic write via temp file and rename; read with validation; `schemaVersion`.
4. `logger.js`: exact format (Box 1 4.6.2), levels, redaction (4.6.5), daily files, 14-day retention, 10 MB cap, silent self-retry.
5. `settings-store.js`: defaults from Box 1 4.5.1, validation per key (types and allowed values from Box 1 file 05), missing keys filled silently, unknown keys kept, repair with backup (Box 1 4.8.1), migration hook.
6. `platform-registry.js`: ship the default entries (Box 1 6.3) with the optional three disabled; validation rules (Box 1 6.2.5).
7. Unit tests (Vitest) for: atomic write survives simulated interruption; corrupt file repair makes a backup and shows the right code; redaction removes cookies, tokens, query strings and paths from sample lines; retention deletes old files only; registry rejects bad entries.
**Gate:** all unit tests pass; manual check that the folder tree matches Box 1 4.3; a test log shows correct line format.
**Report:** "Deskhub can store its settings safely and writes a clean log."

## Stage 4. Profiles and session isolation

**Goal:** profiles work and logins stay separate, **proven with a local test site, not with real platforms**.
**Steps:**
1. `profile-manager.js` per Box 1 file 03: create, rename, delete, select; limits 1 to 8; unique names; folder naming (`profile-<n>-<slug>`); `profile-info.json`.
2. `session-manager.js` per 02-4: path-based session per profile; activation and teardown order.
3. Build the **local test site** in `tests\fixtures\`: a tiny static page served from `127.0.0.1` on a random free port during tests. The page has a button that sets a cookie and local-storage value with a visible label, and shows what is currently stored. (This replaces logging into real platforms; it touches nothing external.)
4. Temporary debug harness (removed or hidden before Stage 5 ends) that opens the test site in a view under the active profile.
5. Execute the isolation tests A-P1 to A-P5 from Box 1 file 08 using the test site as the "platform": set a value as profile 1, switch to profile 2 (value must be absent), set a different value, switch back (profile 1's value present, profile 2's absent), restart (both persist), delete profile 2 (folder gone), clear logins on profile 1 (profile 2 unaffected, if recreated).
6. Prove where data lands: list the files under each profile's `logins-and-site-data` after the tests.
**Gate:** all five isolation tests pass with evidence; folder layout matches Box 1; no data appears outside the root. If isolation cannot be achieved, **stop and report** (Box 1 3.5.4); do not continue to the UI pretending profiles work.
**Report:** "Separate logins for separate profiles are proven to work (tested with a local test page)."

## Stage 5. Shell interface

**Goal:** the whole Deskhub interface exists with correct layout, tokens and states, running with real data, without platform views yet (Home cards open a placeholder).
**Steps:**
1. Tokens, base styles, theme switching, font scale (02-8).
2. Components per Box 1 file 02: left navigation (expanded, collapsed, tooltip), Home (header, grid, cards, "Open now" row), strip pills (visual only), host badge (visual only), settings (all six sections, every control from Box 1 file 05, instant apply, persisted), profile picker and switcher, policy pages, About.
3. Wire to the bridge: settings read/write, profiles, registry.
4. Keyboard focus order and visible focus rings; accessible names for all controls.
5. Check the interface at 100%, 150%, 200% Windows scaling and at minimum window size 960x600.
6. Contrast check for both themes (4.5:1).
**Gate:** every Box 1 file 02 and file 05 item has a visual match or a documented reason; settings survive restart; theme switch is instant with no flash; no console errors; screenshots saved in `tests\screenshots\` for the owner.
**Report:** screenshots and a plain description.

## Stage 6. Platform views and navigation guard

**Goal:** real platforms open inside Deskhub exactly as Box 1 describes.
**Steps:**
1. `nav-guard.js` with unit tests (02-5), including hostile URL cases.
2. `view-manager.js`: create, show, hide, destroy; bounds from the shell; focus handoff; loading state; host and security reporting to the strip; zoom.
3. Verify honesty features: the host badge shows the true host for every page including sign-in redirects; non-secure pages show the warning state and are refused as navigation targets.
4. Open each enabled platform in turn (one at a time, manually, with the owner's accounts only if the owner is present or says to): record **works / partly / blocked** for loading the page and for sign-in (Box 1 6.5.4). **The builder never types a credential or any text into any platform.** Sign-in testing is done by the owner, or skipped and reported as "not tested".
5. Link handling: confirm an external link opens the default browser (use a link on the local test site, not a platform).
6. Confirm structurally that platform views have no preload and that the code contains no `executeJavaScript`, `insertCSS` or equivalent for platform views (search the code; record the search and result).
**Gate:** platform pages load; switching preserves state; nav guard tests pass; the structural search is clean; per-platform status table written.
**Report:** per-platform status in plain words.

## Stage 7. Behaviour completeness

**Goal:** everything dynamic in Box 1 works.
**Steps:**
1. Several platforms open at once; `maxOpenPlatforms` with toast T-02; sleep after N minutes; manual sleep; wake; sleeping pill dot and message.
2. Overlay layer for dialogs, menus, toasts (02-3.4) or the documented fallback.
3. All dialogs D-01 to D-05 and toasts T-01 to T-05 with exact wording.
4. All keyboard shortcuts (Box 1 2.13); verify none interfere with typing in a platform text box.
5. All errors in Box 1 file 07: simulate each (disconnect network, force a view crash, corrupt files, block disk writes in a test folder), check wording, buttons, copy-details content (redacted).
6. Window state restore, single instance, startup behaviours (`startup.screen`, `reopenPlatforms`).
7. Data maintenance actions: clear logins, reset settings, clear everything (with the RESET confirmation), open data folder, log retention.
**Gate:** each item demonstrated with log evidence; error wording matches Box 1 file 07 exactly; no crash during forced failures.
**Report:** plain list of behaviours verified.

## Stage 8. Quality pass

**Goal:** remove roughness, confirm standards.
**Steps:**
1. Reread Box 1 file 02 section by section against the running app; fix differences.
2. Accessibility pass: keyboard-only use of the whole app; Narrator names; high-contrast mode.
3. Performance: with four platforms open, switching under 100ms; shell never freezes; memory use noted.
4. Code quality pass: remove dead code and debug harnesses; make sure every file has a short header comment saying its job; naming consistent; no giant files (guideline: under 300 lines; split otherwise).
5. Search the logs of a full session for forbidden content (cookies, tokens, full URLs, text) (Box 1 A-D4).
6. Update `README-FOR-OWNER.md`: how to run, test, build, where each thing lives, the module map in two sentences each.
**Gate:** Box 1 acceptance tests A-L, A-V, A-D, A-Q all pass in dev mode.

## Stage 9. Packaging

See file 04. **Gate:** installer and portable `.exe` produced; installed app tested on this laptop; uninstall tested; no problems in the logs.

## Stage 10. Final acceptance and handover

**Steps:**
1. Run the full Box 1 acceptance list (file 08, 8.3) against the **installed** app; record each result.
2. Run the cleanliness check (01-1.8).
3. Update `BUILD-LOG.md`, `DECISIONS.md`, `DEPENDENCIES.md`, `README-FOR-OWNER.md`.
4. Send the **delivery message** (07-3.4).
**Gate:** every acceptance item is "passed" with evidence, or "not done" with a plain reason; zero silent gaps (R-TEST-06).
