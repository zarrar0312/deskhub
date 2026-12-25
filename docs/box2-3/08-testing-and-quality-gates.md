# 08. Testing and Quality Gates

## 8.1 Philosophy
Nothing is "done" until it has been **run, observed and recorded**. Testing is how trust is earned, because the owner may not read every line. Tests protect the owner from half-broken handovers.

## 8.2 Test layers

| Layer | Tool | What it covers | Never covers |
|---|---|---|---|
| Unit | Vitest | Pure logic: settings validation, JSON store, logger redaction and retention, platform registry validation, navigation guard (including hostile cases), profile rules, error catalogue wording | UI appearance |
| Integration | Vitest or small scripts running main-process modules together | Startup order, repair flow, migration, atomic write under interruption, profile switch teardown order | Real websites |
| Shell end-to-end | Playwright (Electron support) driving **Deskhub's own shell only** | Navigation, settings controls, dialogs, keyboard shortcuts, theme switching, profile picker | **Platform pages: never** (R-SCOPE-01, R-TEST-05) |
| Isolation | Local test website on `127.0.0.1` plus the session system | Cookie and storage separation between profiles | Real accounts |
| Manual | The builder, by eye, with screenshots; the owner where accounts are needed | Visual match to Box 1, accessibility, scaling, real platform loading, sign-in | |
| Packaged | Installed and portable `.exe` | Everything in 04-5 | |

## 8.3 Evidence rules

- **08-3.1** Each test result is stored: name, date, version, result, evidence reference.
- **08-3.2** Screenshots saved in `tests\screenshots\` named `stageNN-<what>-<theme>-<scale>.png`.
- **08-3.3** Unit and integration tests run via `scripts\test.cmd`; the full output is saved and the summary quoted in the log.
- **08-3.4** A flaky test is run five times; results recorded; flakiness is a defect to fix, not to ignore.
- **08-3.5** Tests are part of the deliverable and stay in `tests\`.

## 8.4 The local test website (isolation fixture)

A tiny static site in `tests\fixtures\isolation-site\`, served from `127.0.0.1` on a free port by a test-only script (not shipped).
- Page title "Isolation test page".
- Button "Save test cookie": sets a cookie `deskhub_test` with a random value and the same value in local storage; the page shows the stored values.
- Button "Show stored values": displays current cookie and storage.
- Used by Stage 4 and by shell tests; never reachable from the shipped app.

## 8.5 Test matrix (maps to Box 1 file 08, section 8.3)

| Box 1 test | Method | Stage |
|---|---|---|
| A-L1 to A-L7 layout and look | Shell end-to-end plus screenshots at 100/150/200% | 5, 8 |
| A-V1 platform loads | Manual, one at a time, loading only | 6, 9 |
| A-V2 switching speed and state | Manual with timing from logs | 7, 8 |
| A-V3 close and reopen | Shell end-to-end plus manual | 7 |
| A-V4 sleep and wake | Integration plus manual | 7 |
| A-V5 external link to default browser | Local test page link | 6 |
| A-V6 nothing added to platform pages | Code search (no preload, no executeJavaScript, no insertCSS); view creation options inspected in a unit test | 6, 8 |
| A-P1 to A-P5 profiles | Isolation fixture, then repeated on the installed app | 4, 9 |
| A-D1 folder layout | Integration plus manual listing | 3, 9 |
| A-D2 corrupt settings | Integration | 3 |
| A-D3 interrupted write | Integration (simulated) | 3 |
| A-D4 log redaction | Unit plus pattern search across a full session's logs | 3, 8 |
| A-D5 log retention | Unit | 3 |
| A-D6 no network from Deskhub itself | Observe network activity while on Home and Settings (use Windows built-in tools); record | 8, 9 |
| A-E1 offline | Manual (network off) | 7 |
| A-E2 each error code | Simulated, one by one, with wording check | 7 |
| A-Q1 no crash, no half feature | Whole-session run plus forced failures | 8, 9 |
| A-Q2 every requirement traced | Requirement-to-evidence table | 10 |

The builder keeps `tests\TRACE.md`: a table of every requirement ID in Box 1 files 02 to 07 with the test or check that proves it and its status word (07-8).

## 8.6 Forced-failure tests (Stage 7)

Simulate, observe, and record the on-screen wording:
- Network off while a platform is open and while opening one.
- A platform view crashed on purpose (terminate its renderer through the supported development call).
- `app-settings.json` made invalid; `platforms.json` made invalid; `profile-info.json` removed.
- Settings file made newer than supported (`schemaVersion` higher).
- Root folder made read-only (test folder only) or filled disk simulated through a small test volume or injected failure; check E-DISK-001.
- Second launch of the app.
- Insecure `http` target through the navigation guard test.
- A certificate error (use a local test server with a self-signed certificate on the test fixture) to confirm E-NET-005 and that no bypass exists.

## 8.7 Quality gates (checklist applied at every stage gate)

1. The stage's own gate checks pass, with evidence.
2. Unit and integration tests all pass.
3. No error or warning in the log that is not explained.
4. No new files outside the project folder (spot check).
5. `DEPENDENCIES.md`, `DECISIONS.md` and `BUILD-LOG.md` are current.
6. No rule in file 05 was broken; if one was, it is stated and fixed.
7. Checkpoint created (03-0.4).
8. Progress message sent (07-3.1).

## 8.8 Handover checklist (Stage 10; every line must be Passed or explained)

**Product lines**
- [ ] No automation of any platform page anywhere in code or tests.
- [ ] No preload, `executeJavaScript` or `insertCSS` on platform views (search recorded).
- [ ] Only official registry addresses; each re-verified and dated.
- [ ] Real host shown for every page including sign-in redirects.
- [ ] No spoofed browser identity.
- [ ] No network activity by Deskhub itself.

**Data**
- [ ] Folder tree and names exactly as Box 1 (with the OneDrive override documented if used).
- [ ] Every folder has `ABOUT-THIS-FOLDER.txt`.
- [ ] Logs follow the format; a full-session log search shows no forbidden content.
- [ ] Uninstall leaves the data folder; instructions to delete it are in the README.

**Look and feel**
- [ ] Matches Box 1 file 02 at 100/150/200% scaling and minimum window size.
- [ ] Light and dark themes pass contrast.
- [ ] No browser-like controls anywhere.
- [ ] "Router" appears nowhere; "Deskhub" is used.

**Behaviour**
- [ ] Profiles isolated (installed app, repeated).
- [ ] Switching instant; sleep and wake work; dialogs, toasts and menus visible above platform views.
- [ ] All errors in Box 1 file 07 shown with exact wording.
- [ ] Shortcuts work and never interfere with typing.

**Process**
- [ ] `tests\TRACE.md` complete.
- [ ] `README-FOR-OWNER.md` complete and in plain English.
- [ ] Cleanliness check done (01-1.8).
- [ ] Delivery message follows 07-3.4.

## 8.9 What "done" means
A feature is done when: it is built, it passes its tests, it matches Box 1, its wording is in the catalogue, its failure paths are tested, and its evidence is in the log. Anything less is reported as Partly, Not tested, Not done or Blocked, never as done.
