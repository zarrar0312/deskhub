# 05. Settings Specification

Settings open in the main area (Ctrl+,). Layout: a left list of sections (width 200) and a right content pane. Every control applies instantly unless stated; there is no Save button. Labels are plain English, sentence case, one line of helper text in `textMuted` where needed.

## 5.1 Sections in order

1. Appearance
2. Behaviour
3. Profiles
4. Data
5. Privacy
6. About

## 5.2 Appearance

| Key | Control | Values | Default | Effect |
|---|---|---|---|---|
| appearance.theme | segmented: Light / Dark / System | light, dark, system | system | Switches shell colours instantly. System follows Windows. |
| appearance.accent | five round swatches | mono, slate, sage, amber, plum | mono | Colour of selection bar, focus ring, loading line. |
| appearance.fontSize | segmented: Small / Medium / Large | small, medium, large | medium | Scales shell text only (file 02 2.11.3). |
| appearance.reduceMotion | switch | on/off | off | Removes transitions. Also forced on if Windows animations are off. |
| layout.sidebarCollapsed | switch "Start with the sidebar collapsed" | on/off | off | Initial navigation width. |

## 5.3 Behaviour

| Key | Control | Values | Default | Effect |
|---|---|---|---|---|
| startup.screen | select: "Home" / "Last platform I used" | home, last | last | What appears after launch (after profile pick). |
| startup.reopenPlatforms | switch "Remember open platforms" | on/off | off | If on, last open platforms reappear as sleeping pills. |
| memory.maxOpenPlatforms | stepper 1 to 10 | integer | 6 | Cap before toast T-02. |
| memory.sleepAfterMinutes | select: Never / 15 / 30 / 60 | 0,15,30,60 | 30 | An open platform not viewed for this long sleeps to free memory. Sleeping pills show a hollow dot. Waking reloads the page; the platform's own saved conversation returns by the platform's own logic. |
| system.keepScreenAwake | switch | on/off | off | Prevents the display from sleeping while Router is focused. |
| system.language | select (disabled) | en | en | English only in v1. Control shown disabled with helper "More languages later." |

## 5.4 Profiles

- A list of profiles; each row: initial circle, name, "Current" label on the active one, actions: Rename, Delete (disabled for the last remaining one).
- "Add profile" button (disabled at 8 profiles with helper "Maximum of 8 profiles.").
- Switch: "Switch to this profile" action on non-current rows.
- Switch: `profiles.askAtStartup` "Ask who is using Router at startup" (default on; only visible when two or more profiles exist).

## 5.5 Data

All buttons belong to the **current profile** unless stated.

| Control | Result | Confirmation |
|---|---|---|
| Clear saved logins | Removes this profile's logins and site data | D-02 |
| Reset settings to defaults | Restores app-settings defaults, keeps profiles and logins | D-04 |
| Open data folder | Opens the root folder in Windows Explorer | none |
| Clear everything | Removes all profiles, logins, settings, logs, starts as new | D-05 (requires typing the word RESET in the dialog) |

Helper text under the section: "Everything Router stores is in one folder on this laptop."

## 5.6 Privacy

| Key | Control | Default | Effect |
|---|---|---|---|
| privacy.allowMicrophone | switch "Allow microphone for platform voice features" | off | When on, platform pages may request the microphone through the normal Windows permission. Camera, location and notification requests are always declined in v1. |

Static information lines in this section:
- "Router has no account, no server and sends nothing anywhere."
- "Your conversations stay on each platform's website. Router cannot see them."
- Links (open in default browser): Privacy policy, Terms of use.

## 5.7 About

- App name and version (for example "Router 1.0.0"), build date.
- One-paragraph description of what Router is and is not (from file 01 1.1.3 and 1.1.4).
- The honest-limits text: "Profiles keep logins separate for convenience. They are not a security lock."
- Notice: "Router is an independent tool. It is not affiliated with, endorsed by or sponsored by the AI platforms it opens. Each platform's name and trademarks belong to its owner. Using a platform is subject to that platform's own terms."
- Links: each platform's official site (opens in default browser), Privacy policy, Terms of use, Open source notices (if any are bundled).
- Button: "Copy diagnostic info" copies version, Windows version, and the last 50 log lines with no personal content (same redaction as 4.6.5).

## 5.8 Policy documents

- **5.8.1 Privacy policy** and **Terms of use** are plain-text pages bundled in the app and viewable in the main area (not fetched from a server). Content requirements:
  - Privacy: states no account, no server, no analytics, all data local in the named folder, how to delete it, that platforms collect data under their own policies.
  - Terms: states the app is provided as is, user is responsible for following each platform's terms, no affiliation, no warranty.
- **5.8.2** The final legal wording must be reviewed by the owner before public release (see file 08 future/release list).
