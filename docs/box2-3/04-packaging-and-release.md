# 04. Packaging and Release (producing the Windows `.exe`)

## 4.1 Goal
Produce, from the project folder, a Windows 11 installer `.exe` and a portable `.exe` named Deskhub, test them on the owner's laptop, and hand them over with plain instructions. Nothing is installed globally to do this (file 01).

## 4.2 Packaging tool configuration (electron-builder, pinned)

Configuration lives in `package.json` under `build` (or a separate `electron-builder.yml`; choose one, record in `DECISIONS.md`).

| Setting | Value | Reason |
|---|---|---|
| `appId` | `com.deskhub.app` (placeholder, owner may change before public release) | Windows identity of the app |
| `productName` | `Deskhub` | Name shown in Windows and the installer |
| `directories.output` | `release` | Output inside the project folder |
| `files` | only built interface, main, preload, shared, assets, package.json | Keep the package small; exclude tests, docs, dev-data, tools, caches, checkpoints |
| `asar` | `true` | Single archive for app code |
| `win.target` | `nsis` and `portable`, both `x64` (add `arm64` only if the laptop is arm64) | Installer plus a no-install copy |
| `win.icon` | `assets\icon.ico` (multi-size 16 to 256) | Monochrome, minimal icon made by the builder |
| `nsis.oneClick` | `false` | Let the user choose install folder and see what happens |
| `nsis.perMachine` | `false` | Install for the current user only; no administrator rights needed |
| `nsis.allowToChangeInstallationDirectory` | `true` | Owner control |
| `nsis.createDesktopShortcut` | `true`; `createStartMenuShortcut` `true` | Easy launch |
| `nsis.deleteAppDataOnUninstall` | `false` | **Uninstalling never deletes the user's data folder** (logins, settings, logs) |
| `artifactName` | `Deskhub-Setup-${version}.exe` and `Deskhub-Portable-${version}.exe` | Clear names |
| Auto-update | none configured | v1 has no update server (Box 1 4.9) |
| Code signing | none (see 4.4) | |

## 4.3 Build procedure (Stage 9)

1. Run the full unit test suite; must pass.
2. Build the interface with Vite into a build folder; confirm it contains no source maps pointing at private paths (disable source maps in production or confirm harmless).
3. Run `scripts\build-exe.cmd`, which calls `env.cmd`, then the packaging tool.
4. **Known Windows packaging trap (symbolic links).** The packaging tool downloads a helper bundle (code-signing tools) and extracts it; on Windows this can fail with a message about creating symbolic links when Windows is not allowed to create them for normal users. Handling order:
   1. If the project config can disable the signing-tool step (`win.signAndEditExecutable: false`) and the executable still gets its name and icon through another documented route, use that and record the trade-off (icon resource may be missing from the portable `.exe`; test it).
   2. Otherwise ask the owner to turn on Windows **Developer Mode** (Settings > System > For developers), explain in one sentence what it does and that it can be turned off again, wait for the owner to confirm, then retry.
   3. Never run the build as administrator without the owner's explicit say-so, and never change security settings yourself.
5. Confirm outputs exist in `release\`: the setup `.exe`, the portable `.exe`, and any helper files the tool writes. Record sizes.
6. Confirm the package contents: unpack or list the app archive; verify there is no `dev-data`, no `tools`, no test fixtures, no checkpoints, no logs, no secrets.

## 4.4 Windows warnings (tell the owner in advance, in plain words)

The `.exe` is **not code-signed**. On first run Windows SmartScreen may say "Windows protected your PC / unknown publisher". This is normal for a personal app. The owner clicks "More info", then "Run anyway". Code signing needs a paid certificate and is a pre-public-release item (file 09). The builder must **never** try to silence SmartScreen, disable Windows Security, or add exclusions.

## 4.5 Testing the packaged app (Stage 9 gate)

Run each test against the **installed** app and again against the **portable** app:

| Test | Pass condition |
|---|---|
| Install | Installs for the current user without administrator prompt; shortcuts created |
| First launch | Window opens at 1280x800; profile "Me" created; Home shows; no errors in log |
| Data root | Folder tree created exactly as Box 1 4.3 (or the OneDrive fallback, if applicable) with all `ABOUT-THIS-FOLDER.txt` files |
| Name check | The words "Router" appear nowhere visible in the product (window, installer, About, shortcuts, folder names, log lines); search resources for the string |
| Platforms | Each enabled platform loads its real page (record status) |
| Profiles | Isolation tests repeated by hand with the local test page (a `--test-page` development flag is allowed only in development builds and must not exist in the packaged app) |
| Restart | Settings, profiles, window state persist |
| Single instance | Second launch focuses the first |
| Offline | With network off, E-NET-001 appears with correct wording |
| Network behaviour | On Home and Settings, Deskhub makes no network connections of its own (Box 1 A-D6) |
| Uninstall | Removes the program and shortcuts; the data folder remains (confirm and tell the owner how to delete it by hand) |
| Reinstall | New install picks up existing data correctly |
| Portable | Runs without install; writes data to the same root folder rules |
| Scaling | 100/150/200% display scaling look correct |

Each result is logged with date, version and evidence.

## 4.6 Version numbers

- Semantic style `MAJOR.MINOR.PATCH`. First build: `0.1.0`. A tested complete v1 handover: `1.0.0` only when the owner says so; until then `0.x`.
- The version string lives in `package.json` only and is read by the app for About and logs.

## 4.7 Handover contents (what the owner receives)

1. `release\` with the two `.exe` files.
2. `README-FOR-OWNER.md` (plain English): how to install, where data lives, how to delete data, how to run in development, how to rebuild, what each folder is, how to change a setting like the accent colours or add a platform entry (future).
3. `BUILD-LOG.md`, `DECISIONS.md`, `DEPENDENCIES.md`.
4. The delivery message (07-3.4).
5. A list of **known limitations** in plain English (for example per-platform sign-in status, unsigned app).

## 4.8 Rebuild reproducibility

A second build from the same folder with the same lock file must produce a working `.exe` the same way. The builder confirms by running `clean.cmd`, rebuilding once, and checking that the result passes the smoke tests (launch, data root, one platform load). Report the result.

## 4.9 Things packaging must never do

- Never bundle the owner's data, logins or logs.
- Never embed credentials or tokens.
- Never include analytics, crash reporters or update checks.
- Never add startup entries, services, scheduled tasks or registry keys beyond what the standard installer needs for uninstall and shortcuts. List every such item for the owner.
