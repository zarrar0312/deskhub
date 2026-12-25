# 01. Environment and the Single Project Folder

## 1.1 The owner's laptop (starting state)

- Windows 11.
- Installed on purpose: Python, VS Code, Git.
- **Not installed:** Node.js, npm, any JavaScript tooling, any build tools. The owner removed them deliberately to control what lives on the laptop.
- The owner gives the builder one **dedicated folder** (empty or nearly empty) as the workspace. Call it `<PROJECT>`.

**The goal of this file:** after the whole build, the laptop contains nothing new except (a) the contents of `<PROJECT>` and (b) what Windows itself creates when the finished app is installed and run. Deleting `<PROJECT>` removes every trace of the build.

## 1.2 Absolute rules about location

- **01-2.1** Every file the builder creates lives under `<PROJECT>`.
- **01-2.2** Every download (tools, packages, framework binaries, caches, installers used for building) lands under `<PROJECT>`.
- **01-2.3** Nothing is installed globally: no `npm install -g`, no system PATH edits, no registry edits, no environment variables set permanently, no Windows features turned on without the owner's say-so.
- **01-2.4** The builder never reads, writes or deletes anything outside `<PROJECT>`, except: (a) reading Windows information it needs for pre-flight checks, (b) writing the installed app's runtime data folder **when running the finished installed app during testing** (`Documents\Deskhub\` or the fallback in 02-9), and (c) the Windows temp folder when a tool insists on it (then logged and cleaned afterwards).
- **01-2.5** If a tool tries to write outside `<PROJECT>`, redirect it with its configuration (see 1.6). If it cannot be redirected, stop and ask the owner (07-4.3).
- **01-2.6 The one honest exception.** Some Windows-level components cannot live inside a folder (for example, Windows' own SmartScreen cache or Visual C++ runtime that Electron needs on a bare Windows). Windows 11 already includes what Electron needs. If a missing system component is ever required, stop and ask.

## 1.3 Project folder layout (target)

```
<PROJECT>\
  BUILD-LOG.md                    (running record of every action; file 07)
  DEPENDENCIES.md                 (every package, version, reason, source)
  README-FOR-OWNER.md             (plain-English guide: how to run, build, where things are)
  DECISIONS.md                    (every choice made where the boxes were silent)
  docs\
    box1\                         (read-only copies of Box 1)
    box2-3\                       (read-only copies of this box)
  tools\
    node\                         (portable Node.js, unzipped here)
    downloads\                    (original downloaded zips and checksum files, kept for audit)
  .cache\
    npm\                          (npm download cache)
    electron\                     (Electron binary cache)
    electron-builder\             (packaging tool cache)
    temp\                         (TEMP redirected here during builds)
  scripts\
    env.cmd                       (sets session-only variables, see 1.6)
    dev.cmd                       (run the app in development mode)
    test.cmd                      (run all tests)
    build-exe.cmd                 (produce the Windows installer)
    clean.cmd                     (delete build output and caches safely)
  src\
    main\                         (Electron main process: Node-side code)
    preload\                      (the small safe bridge for the shell window)
    renderer\                     (React interface)
    shared\                       (constants and schemas used by both sides)
  assets\                         (icons and static files)
  tests\
    unit\
    shell-e2e\
    fixtures\                     (the local test site used for isolation tests)
  dev-data\                       (Deskhub's runtime data root when run in development)
  checkpoints\                    (source snapshots after each passed stage; see 03-0.4)
  release\                        (final .exe files)
  package.json
  package-lock.json
  .npmrc
  vite.config.js
```

Do not add folders not listed here without recording the reason in `DECISIONS.md`.

## 1.4 Pre-flight checks (Stage 0; each result goes into BUILD-LOG.md)

| Check | How | Pass condition | If it fails |
|---|---|---|---|
| Windows version | read system info | Windows 11 | report, continue only if the owner agrees |
| Architecture | read system info | 64-bit (x64) or arm64; record which | choose matching Node and Electron builds |
| Free disk space on the project drive | read drive info | at least 6 GB free | stop; ask owner to free space |
| Project path | inspect string | no spaces, shorter than 60 characters, not inside OneDrive, not on a network drive | stop; ask owner to choose a short folder like `C:\deskhub` |
| Project folder state | list contents | empty except the owner's box files | ask before touching anything else |
| Internet | try the official download hosts | reachable | report; offer to retry |
| Git present | run version command (read-only) | present (owner has it); **do nothing else with Git** | note only |
| Python present | read-only version check | note only; Python is not used by this project | note only |
| PowerShell policy | read current policy | note only; do **not** change it (use `.cmd` scripts) | note only |
| Developer Mode | read whether Windows symlink creation is allowed | note result (needed for one packaging tool, see 04-3) | note only; handled in packaging |
| Antivirus interference | note if Windows Security quarantines anything | note only | report plainly |

Why short path, no OneDrive: long paths hit Windows' 260-character limit with deep `node_modules`; OneDrive locks files while syncing and corrupts caches.

## 1.5 Portable Node.js (the single tool everything else rests on)

- **01-5.1 Source.** Official Node.js release site only (nodejs.org). Choose the current **LTS** line, the Windows **zip** build (`win-x64` or `win-arm64`, matching 1.4).
- **01-5.2 Version choice.** Look up the current LTS version at build time. Record the exact version. Prefer a release at least 14 days old unless it is a security fix.
- **01-5.3 Verify.** Download the matching `SHASUMS256.txt` from the same official site, compute the SHA-256 of the zip, compare. Mismatch: delete, retry once, then stop and report. Keep the zip and checksum in `tools\downloads\`.
- **01-5.4 Install.** Extract the zip into `tools\node\` (so `tools\node\node.exe` and `tools\node\npm.cmd` exist). No installer, no registry change, no PATH change.
- **01-5.5 Pin.** Write the exact version into `DECISIONS.md` and into `package.json` `engines`.
- **01-5.6 Use.** Every command runs through `scripts\env.cmd` (1.6) so the portable Node is the only Node visible.

## 1.6 Session-only environment (`scripts\env.cmd`)

All scripts begin by calling `scripts\env.cmd`, which sets variables **for that command window only** (they vanish when it closes). It must:

1. Put `<PROJECT>\tools\node` at the front of PATH for this session.
2. Point caches into the project:
   - `npm_config_cache=<PROJECT>\.cache\npm`
   - `ELECTRON_CACHE=<PROJECT>\.cache\electron`
   - `ELECTRON_BUILDER_CACHE=<PROJECT>\.cache\electron-builder`
   - `TEMP` and `TMP` = `<PROJECT>\.cache\temp`
3. Disable telemetry and update nags: `npm_config_fund=false`, `npm_config_update_notifier=false`, `DISABLE_OPENCOLLECTIVE=1`, `ADBLOCK=1`.
4. Print a short confirmation of which Node and npm are active and that the cache paths are inside the project.
5. Never touch Windows system settings.

`.npmrc` in the project also fixes: `cache=./.cache/npm`, `save-exact=true`, `audit=true`, `fund=false`, `engine-strict=true`. The registry is the default official npm registry only.

Backup mechanism for stubborn tools: if a tool ignores the variables above, the builder (a) searches that tool's documented configuration, (b) tries its documented alternatives, and (c) only then asks the owner. It never "fixes" it by installing globally.

## 1.7 What the owner must do by hand (nothing, ideally)

The builder tells the owner plainly if any step needs the owner. Possible human steps and why:
- Close and reopen a window (to refresh environment).
- Click "Allow" if Windows Security or SmartScreen prompts about the test build.
- Turn on Windows **Developer Mode** (only if packaging needs it; see 04-3), a one-time Windows setting the owner can reverse. The builder never turns it on by itself.
- Restart the laptop (rare).

## 1.8 Cleanliness check at handover (Stage 10)

The builder lists, in plain English, everything outside `<PROJECT>` that now exists because of the work: expected result is "nothing, except Deskhub's own data folder created by the installed app when it was tested, and the installed app itself if the owner chose to install it". If anything else exists, report it with its path.
