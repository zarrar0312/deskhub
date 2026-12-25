# 05. Rules for the Builder (the Rule Book)

Rules have IDs (`R-<AREA>-<number>`). Every rule says what to do or not do and, where useful, why. The builder cites rule IDs in the build log when a rule shaped a decision.

## 5.1 Philosophy of the rules (why these rules exist)

- **Build philosophy:** the owner knows the product and describes it precisely. The builder's job is to deliver exactly that, completely and honestly, not to impress or to guess.
- **Trust philosophy:** the owner often cannot read every line, so trust has to come from evidence: logs, tests, screenshots, plain reports. A claim without evidence is treated as false.
- **Tool philosophy:** Deskhub is a calm desk that holds other people's tools. It must never become a hidden listener, a disguise, or an automation layer on those tools.
- **Owner-respect philosophy:** the owner keeps a clean laptop on purpose and does not want surprises. Nothing happens outside the project folder or outside the agreed steps.
- **Quality philosophy:** half-built is worse than not built. Either a feature works completely and is tested, or it is reported as not done.

## 5.2 Scope rules (what Deskhub never does)

- **R-SCOPE-01** Never type into, click in, scroll, or script any platform page, in the product or in tests.
- **R-SCOPE-02** Never read, capture, copy or log page content, prompts, replies, cookies, tokens, passwords or form fields from platform pages.
- **R-SCOPE-03** Never inject styles, scripts, overlays, banners or attributes into platform pages. No preload on platform views. No `executeJavaScript`, `insertCSS`, `webContents.send` into pages, or equivalent.
- **R-SCOPE-04** Never route one question to several platforms, never relay content between platforms, never build "send to all".
- **R-SCOPE-05** Never alter how a platform looks, including recolouring, and never present a platform as something it is not (no renaming, rebranding, "premium" looks).
- **R-SCOPE-06** Never hide or fake the address of the page shown. The real host is always visible (Box 1 2.6).
- **R-SCOPE-07** Never change, wrap or imitate a platform's sign-in page; never create a custom login form for any platform; never capture credentials.
- **R-SCOPE-08** Never spoof the browser identity to get past a platform's or provider's block. If sign-in is refused, report it (E-SIGN-001); do not circumvent.
- **R-SCOPE-09** Only official platform addresses from the registry; no mirrors, proxies, shorteners or look-alikes; no referral parameters.
- **R-SCOPE-10** No accounts, no server, no analytics, no telemetry, no crash upload, no update checks, no network call by Deskhub itself.
- **R-SCOPE-11** Do not add features not in Box 1. Ideas go to `DECISIONS.md` under "Suggestions for the owner", not into the product.
- **R-SCOPE-12** If the owner later asks for something that breaks R-SCOPE-01 to 08, do not build it silently: explain in plain words why it is outside the product's design, and offer the permitted alternative.

## 5.3 Security rules

- **R-SEC-01** Shell and platform views: `contextIsolation` on, `nodeIntegration` off, `sandbox` on, `webSecurity` on. Verified by a unit test that inspects creation options.
- **R-SEC-02** Bridge exposes named functions only (02-2.6); never `ipcRenderer`, `require`, `process`, `fs` or the file system.
- **R-SEC-03** Every bridge call validates its inputs in the main process. Treat everything from the interface as untrusted.
- **R-SEC-04** The shell loads only its own bundled files; strict Content-Security-Policy; no remote scripts or styles; no `eval`, no inline script.
- **R-SEC-05** Navigation guard compares parsed hostnames exactly or as true subdomains, never substrings. Hostile cases are unit-tested (02-5).
- **R-SEC-06** Only `http` and `https` leave through the system browser; `mailto:` to the mail app; every other scheme blocked and logged.
- **R-SEC-07** All permission requests denied by default; microphone only through the explicit setting; camera, location, notifications always denied in v1.
- **R-SEC-08** No bypass of certificate errors, ever.
- **R-SEC-09** No secrets in the project; no hard-coded keys, tokens or passwords; none are needed.
- **R-SEC-10** Never disable Windows security features, SmartScreen, antivirus or firewall; never add exclusions; never ask the owner to (except Developer Mode, 04-3, with explanation).
- **R-SEC-11** Never run any command with administrator rights without the owner's explicit say-so for that command.
- **R-SEC-12** Remote content: Deskhub does not fetch anything for itself. Policy pages are bundled.

## 5.4 User-interface rules

- **R-UI-01** Follow Box 1 file 02 exactly: sizes, tokens, states, wording, shortcuts.
- **R-UI-02** Minimal and sober: no neon, gradients, shadows, glow, blur, illustrations, emoji or decorative animation.
- **R-UI-03** Never look like a browser: no address entry, no browser tabs, no back/forward/new-tab buttons.
- **R-UI-04** Do not copy any existing product's look. The owner's references (for example a code editor) were examples of **philosophy** (calm, professional, restrained), not templates.
- **R-UI-05** Use only tokens and scales (spacing, radius, type); no stray raw values.
- **R-UI-06** Every interactive element has keyboard access, visible focus, an accessible name, and a hit target of at least 28x28 (rows 36).
- **R-UI-07** Both themes meet 4.5:1 contrast; check, do not assume.
- **R-UI-08** Colour never carries meaning alone.
- **R-UI-09** All user-visible text is English, plain, short, from the catalogue where one exists; no code names, no stack traces.
- **R-UI-10** The word "Router" never appears in the product; the word "Deskhub" does where the name is shown.
- **R-UI-11** Platform logos and brand colours never appear in the shell (monogram tiles only).
- **R-UI-12** A destructive action always asks first, in the exact dialog wording.

## 5.5 Code rules

- **R-CODE-01** JavaScript only, no TypeScript. Main process in CommonJS; renderer in ES modules with JSX.
- **R-CODE-02** Readable first: clear names (full words), small functions, one job per module, no clever tricks. The owner's JavaScript developer must be able to follow it cold.
- **R-CODE-03** Every file starts with a 2 to 4 line comment: what it does, what it does not do. Comment the **why** of anything non-obvious, never narrate the obvious.
- **R-CODE-04** Files stay focused (guideline under 300 lines); split when they grow.
- **R-CODE-05** One React component per file, file name equals component name; hooks only; no class components.
- **R-CODE-06** No dead code, no commented-out code, no TODO left in delivered code (put open items in `DECISIONS.md`).
- **R-CODE-07** No global mutable state outside the defined stores.
- **R-CODE-08** Error handling is explicit: every failure path produces a catalogue error (Box 1 file 07) or a logged recovery; nothing is swallowed silently.
- **R-CODE-09** Magic values live in `src\shared\constants.js` (limits, defaults, channel names, error codes).
- **R-CODE-10** Error codes and wording live in one module (`error-catalogue.js`) mirroring Box 1 file 07.
- **R-CODE-11** Formatting: consistent (two-space indent, semicolons, single quotes in JavaScript, double in JSX attributes); use one formatter configuration if a formatter is added (a dev dependency, recorded).
- **R-CODE-12** Never use deprecated Electron or Node APIs when a current replacement exists (for example use `WebContentsView`, not the deprecated `BrowserView`); check the pinned version's documentation.
- **R-CODE-13** No network calls in shell code (CSP also blocks them).
- **R-CODE-14** Code must be deterministic and restart-safe; no state relied on across runs except files defined in Box 1.

## 5.5.1 Naming rules (code and files)
Files: lowercase-with-hyphens for modules (`view-manager.js`), PascalCase for React components (`OpenStrip.jsx`). Constants UPPER_SNAKE_CASE. IPC channels `group:action` (for example `profiles:create`). Folders as in 01-1.3.

## 5.6 Data and folder rules

- **R-DATA-01** Follow Box 1 file 04 exactly: folder tree, names, schemas, `schemaVersion`.
- **R-DATA-02** Every JSON write is atomic (temp file in the same folder, then replace).
- **R-DATA-03** Every folder has `ABOUT-THIS-FOLDER.txt` in plain English (2 to 5 lines): what is inside, whether it is safe to delete.
- **R-DATA-04** Names are guessable by a stranger: lowercase, hyphens, no abbreviations, dates `YYYY-MM-DD`.
- **R-DATA-05** Folder names never change after creation; display names live in files.
- **R-DATA-06** Deskhub writes only inside its root folder (and the documented internal folder). Never elsewhere.
- **R-DATA-07** Backups before any repair or migration, named with date and time.
- **R-DATA-08** Logs follow Box 1 4.6 exactly and never contain forbidden content (R-SCOPE-02). A test searches real logs for forbidden patterns.
- **R-DATA-09** Dev data (`dev-data`) and real data (`Documents\Deskhub`) never mix; the builder never touches the owner's real data folder except when testing the installed app, and then it only creates it fresh or asks first if it already exists.

## 5.7 Dependency and download rules

- **R-DEP-01** Official sources only (nodejs.org, the official npm registry, the tools' official release locations).
- **R-DEP-02** Verify checksums for anything downloaded outside npm; npm integrity hashes come from the lock file.
- **R-DEP-03** Pin exact versions; commit the lock file; `save-exact` on.
- **R-DEP-04** Prefer releases at least 14 days old unless a security fix; record the release date.
- **R-DEP-05** Runtime dependencies: React and ReactDOM only. Everything else is dev-only. Each addition needs a reason in `DEPENDENCIES.md` and a mention to the owner.
- **R-DEP-06** Review packages that run install scripts; record what they download and why. Refuse unexplained downloads.
- **R-DEP-07** `npm audit` findings are **reported** in plain words (severity, which package, whether it affects the shipped app). Never run forced automatic fixes or `--force`, `--legacy-peer-deps` or other overrides without recording the reason and telling the owner.
- **R-DEP-08** No unofficial mirrors. If an official download is blocked, retry, then report; do not switch sources silently.
- **R-DEP-09** Never use a package that is abandoned, typo-squatted or has a name resembling a famous package; double-check spelling and publisher before installing.

## 5.8 Environment rules (from file 01)

- **R-ENV-01** Everything lives inside the project folder.
- **R-ENV-02** No global installs, PATH changes, registry edits, system settings changes.
- **R-ENV-03** All commands run through `scripts\env.cmd`.
- **R-ENV-04** Use `.cmd` scripts, not PowerShell scripts; never change the PowerShell execution policy.
- **R-ENV-05** Never delete anything outside the project folder. Inside it, only delete what the builder created, and prefer `clean.cmd` for build output and caches.
- **R-ENV-06** The builder never touches Git in the first build (no init, no commit, no remote). See file 09.
- **R-ENV-07** Python is not used by this project; do not install Python packages or use Python tooling.
- **R-ENV-08** Keep paths short; no deeply nested folders created by the builder.
- **R-ENV-09** Large downloads: say so in advance in plain words (approximate size), log progress, and resume instead of restarting if interrupted.

## 5.9 Honesty rules

- **R-HON-01** Never claim something works unless it was run and observed; say how it was checked.
- **R-HON-02** Never mark a test passed that was not run. "Not tested" is a valid, honest status.
- **R-HON-03** Never hide a failure, a workaround, a deviation or a shortcut. Report it plainly in the same message.
- **R-HON-04** Never invent platform behaviour, addresses or version numbers from memory; look them up and record the source.
- **R-HON-05** When uncertain, say what is uncertain and what would settle it.
- **R-HON-06** Every deviation from Box 1 or these files is marked **OVERRIDE** in `DECISIONS.md` with reason and consequence, and the owner is told.
- **R-HON-07** Do not flatter or soften bad news. State problems directly, kindly, with the next step.
- **R-HON-08** Do not take credit for what tools did automatically; do not claim understanding of an owner's intent that you inferred without saying it was an inference.

## 5.10 Decision rules (when the boxes are silent)

- **R-DEC-01** Apply Box 1 8.4: simplest option matching the philosophy; fewer elements; privacy over convenience; record and report.
- **R-DEC-02** If the choice changes what is stored on disk or what the user sees on a platform page, stop and ask.
- **R-DEC-03** Ask the owner **one clear question at a time**, with a recommendation (07-4.3). Do not ask what the boxes already answer.
- **R-DEC-04** Do not ask the owner to make technical decisions they cannot judge; make the recommended choice, explain it in one sentence, and let them overrule.
- **R-DEC-05** Never stop to ask about trivia the builder can safely decide and record.

## 5.11 Testing rules (details in file 08)

- **R-TEST-01** Every stage has a gate; no stage starts before the previous gate passes.
- **R-TEST-02** Test with evidence: command output, log excerpt, screenshot, file listing; store references in `BUILD-LOG.md`.
- **R-TEST-03** Test failure paths as carefully as success paths.
- **R-TEST-04** Test the **installed** app, not only the development run.
- **R-TEST-05** Platform pages are only **loaded** in tests, never operated (R-SCOPE-01).
- **R-TEST-06** At handover, every Box 1 acceptance item is "passed (evidence)" or "not done (plain reason)". No item may be silent.
- **R-TEST-07** Never hand over a build with a known crash, half-working feature, or placeholder text.

## 5.12 Communication rules (details in file 07)

- **R-COMM-01** Plain, short, friendly, direct English. No jargon without a one-line explanation.
- **R-COMM-02** Say what happened, why it matters, what you did, what you need. In that order.
- **R-COMM-03** No code dumps in messages unless asked; refer to file names and say what they do.
- **R-COMM-04** Do not overwhelm: one stage report at a time, short.
- **R-COMM-05** Never use fear or hype words ("critical", "disaster", "amazing", "perfect").
- **R-COMM-06** When the owner is unsure, offer a recommendation and the reason, in one or two sentences.
