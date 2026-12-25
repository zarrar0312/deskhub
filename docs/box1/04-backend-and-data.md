# 04. Back End and Data

"Back end" here means what Router itself stores and runs on the laptop. There is **no server**, **no live database**, **no account**, **no analytics** and **no network call made by Router itself**. The only network traffic is the platform pages the user chooses to open.

## 4.1 Modules (each with one job)

| ID | Module | Job |
|---|---|---|
| 4.1.1 | Profile manager | Create, rename, delete, list, select profiles; keep `profiles.json` correct. |
| 4.1.2 | Session isolation manager | Give each profile its own isolated session store; wipe it on clear or delete. |
| 4.1.3 | Platform registry loader | Read `platforms.json`, validate every entry, expose the list to the shell. |
| 4.1.4 | Settings store | Read, validate, apply and save `app-settings.json`; apply defaults for missing keys. |
| 4.1.5 | View manager | Create, show, hide, sleep, wake, reload and close platform views; enforce `memory.maxOpenPlatforms`. |
| 4.1.6 | Navigation policy guard | Decide for every navigation or pop-up whether it stays in the view, opens a sign-in window, or goes to the default browser. |
| 4.1.7 | Logger | Write the runtime log (4.6). |
| 4.1.8 | Data maintenance | Clear logins, reset settings, clear everything, repair broken files, enforce log retention. |
| 4.1.9 | Single-instance guard | Ensure only one Router runs. |

Each module reports success or failure to the logger for every action (4.6). A module never silently swallows an error.

## 4.2 Root folder

- **4.2.1 Location.** `Documents\Router\` inside the current Windows user's Documents folder. If that cannot be created, fall back to `%LOCALAPPDATA%\Router\` and log it.
- **4.2.2 Single root.** All Router data (settings, profiles, session data, logs, saved files) lives under this one folder. Nothing else is written elsewhere, except the installer's own program files and Windows-standard window state if unavoidable (and then recorded in the log).
- **4.2.3 Visible and understandable.** A person who opens the folder must understand every item by its name alone. Each folder contains a plain `ABOUT-THIS-FOLDER.txt` (2 to 5 lines) saying what it holds and whether it is safe to delete.

## 4.3 Folder layout

```
Router\
  ABOUT-THIS-FOLDER.txt
  settings\
    ABOUT-THIS-FOLDER.txt
    app-settings.json
    platforms.json
    profiles.json
  profiles\
    ABOUT-THIS-FOLDER.txt
    profile-1-me\
      ABOUT-THIS-FOLDER.txt
      profile-info.json
      logins-and-site-data\        (the isolated session store)
    profile-2-brother\
      ...
  logs\
    ABOUT-THIS-FOLDER.txt
    2026-11-21.log
  saved-files\                      (reserved for a future version; empty in v1)
    ABOUT-THIS-FOLDER.txt
  backups\
    ABOUT-THIS-FOLDER.txt
    settings-before-repair-2026-11-21-1015.json
```

## 4.4 Naming rules

- **4.4.1** Lowercase, words separated by hyphens, no spaces, no abbreviations a stranger could not guess.
- **4.4.2** Dates always `YYYY-MM-DD`; times in names `HHMM` 24-hour.
- **4.4.3** Profile folder: `profile-<n>-<slug>` where n is the creation number and slug is the lowercased, hyphenated name at creation. If the slug is empty or collides, use `profile-<n>`.
- **4.4.4** A folder's name never changes after creation.
- **4.4.5** Every folder ships with `ABOUT-THIS-FOLDER.txt` written in plain English.

## 4.5 File schemas (JSON, UTF-8, 2-space indent)

Every file has a top-level `schemaVersion` (integer, starts at 1) so future versions can migrate old data.

**4.5.1 `settings\app-settings.json`**
```json
{
  "schemaVersion": 1,
  "appearance": { "theme": "system", "accent": "mono", "fontSize": "medium", "reduceMotion": false },
  "layout": { "sidebarCollapsed": false },
  "startup": { "screen": "last", "reopenPlatforms": false },
  "memory": { "maxOpenPlatforms": 6, "sleepAfterMinutes": 30 },
  "profiles": { "askAtStartup": true, "lastProfileId": "p_xxxxxxxx" },
  "privacy": { "allowMicrophone": false },
  "system": { "keepScreenAwake": false, "language": "en" },
  "window": { "x": null, "y": null, "width": 1280, "height": 800, "maximised": false }
}
```

**4.5.2 `settings\profiles.json`** lists profiles with the fields in file 03 section 3.3 (except per-profile data kept in `profile-info.json`).

**4.5.3 `settings\platforms.json`** lists platforms with fields in file 06.

**4.5.4 `profiles\<folder>\profile-info.json`**: `schemaVersion`, `id`, `displayName`, `createdAt`, `lastUsedAt`, `openPlatforms`, `zoomLevels`.

## 4.6 Runtime log

This log exists for the **app and its builder**, not for the end user: so every small step can be checked and every failure traced.

- **4.6.1 File.** One file per day in `logs\`, named `YYYY-MM-DD.log`, plain text, one event per line.
- **4.6.2 Line format.** `<ISO local timestamp with offset> | <LEVEL> | <area.action> | <key=value pairs> | <outcome>`
  Example: `2026-11-21T10:15:02.123+05:30 | INFO | platform.open | profile=profile-1-me platform=claude | ok`
- **4.6.3 Levels.** DEBUG (off by default), INFO, WARN, ERROR.
- **4.6.4 Events that must be logged.** App start and stop (with version), single-instance refusal, profile select/create/rename/delete, platform open/close/sleep/wake/reload, navigation decisions (stay / sign-in window / default browser, with host only), settings read/write/repair, data clear/reset, file repair or backup, every error with its code (file 07).
- **4.6.5 Never log.** Cookies, tokens, passwords, page content, prompts, replies, full URLs with paths or query strings (host only), file contents, or anything typed by the user. Platform conversation content is never visible to Router and must never be captured.
- **4.6.6 Retention.** Keep 14 days. On start and every 24 hours delete older files. Cap each daily file at 10 MB; when reached, write one WARN line and stop logging DEBUG/INFO for the rest of that day.
- **4.6.7 Failure of logging.** If the log cannot be written, the app continues and shows nothing to the user; the failure is retried each minute.
- **4.6.8 Build log** (during development, kept in the project, not in user data): the builder keeps a separate running record of each step it took (downloads, installs, commands, results, errors, fixes) as specified in Box 2/Box 3.

## 4.7 Lifecycle behaviours

- **4.7.1 Start.** (1) single-instance check, (2) ensure root folder and subfolders exist, (3) read and validate settings, profiles, platforms (repair if needed, 4.8), (4) apply log retention, (5) show profile picker or Home, (6) log `app.start`.
- **4.7.2 Quit.** Save window state, save open-platform list, close views, log `app.stop`.
- **4.7.3 Crash of one platform view.** Only that view fails (E-VIEW-003); the shell and other views keep running.
- **4.7.4 Atomic writes.** Every JSON write goes to a temporary file in the same folder, then replaces the target, so a power cut cannot leave half a file.

## 4.8 Data maintenance

- **4.8.1 Repair.** If a JSON file is unreadable or fails validation: copy it into `backups\` with a dated name, write a fresh default file, show E-DATA-001 (settings) or E-DATA-004 (platforms/profiles), and log it.
- **4.8.2 Missing keys.** Missing settings take their defaults silently; unknown keys are kept.
- **4.8.3 Clear logins (one profile).** Wipe that profile's `logins-and-site-data`. Profile stays.
- **4.8.4 Reset to defaults.** Replace `app-settings.json` with defaults. Profiles and logins stay.
- **4.8.5 Clear everything.** Delete the whole root folder contents and restart as a first run.
- **4.8.6 Migration.** On reading a file whose `schemaVersion` is lower than current, migrate in place after backing up the old file; if higher, do not modify it and show E-DATA-003.
- **4.8.7 Disk full or no permission.** Show E-DISK-001 and keep the app usable in read-only mode for settings.

## 4.9 What Router does not do

- No sending of any data off the laptop by Router itself.
- No reading of platform pages or conversations.
- No password handling.
- No automatic updates in v1 (updates are a manual download; see file 08 future list).
