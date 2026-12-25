# 07. Error States and Messages

## 7.1 Wording rules (for every message the user can see)

- **7.1.1** Plain English a non-technical person understands. Short sentences. No error codes in the main text, no stack traces, no jargon (no "DNS", "TLS", "renderer", "exception").
- **7.1.2** Every message has exactly three parts: **what happened**, **what it means for the user**, **what they can do now**.
- **7.1.3** Never blame the user. Never alarmist ("fatal", "critical"). Never jokey.
- **7.1.4** The short code (for example `E-NET-001`) appears small, in `textMuted`, at the bottom, with a "Copy details" link that copies code, platform id, time and the redacted log lines (4.6.5). Codes help the builder; the user need not read them.
- **7.1.5** Errors never close the app. Only a failure in one component is shown, and the rest keeps working.
- **7.1.6** Every error is also written to the log with its code (4.6).
- **7.1.7** Where an action is possible, the primary button does it (for example "Try again"); there is at most one primary and one secondary button.

## 7.2 Error catalogue

Format: **Code** | where shown | title | body | actions.

### Network and loading
- **E-NET-001** | in the platform view | "No internet connection" | "Router cannot reach NAME right now. Your logins are safe." | Try again; Go Home.
- **E-NET-002** | in the platform view | "NAME is not responding" | "The site took too long to open. It may be busy or down." | Try again; Open in my browser.
- **E-NET-003** | in the platform view | "NAME could not be opened" | "The page did not load. Nothing on your laptop is wrong." | Try again; Go Home.
- **E-NET-005** | in the platform view | "This connection is not secure" | "Router stopped because the site's security check failed. Router will not continue to protect your account." | Go Home; Open in my browser.

### Sign-in
- **E-SIGN-001** | in the platform view | "NAME does not allow sign-in here" | "Some sites block sign-in inside other apps. That is their choice, and Router does not get around it. You can sign in with another method NAME offers, or use NAME in your normal browser." | Open NAME in my browser; Go Home.
- **E-SIGN-002** | toast | "Signed out of NAME." | "NAME ended your session. Sign in again to continue." | none.

### Platform views
- **E-VIEW-001** | in the platform view | "NAME is sleeping" | "Router paused it to save memory." | Wake NAME. (Not an error; informational state.)
- **E-VIEW-002** | toast T-02 | memory cap | see file 02 2.8.3.
- **E-VIEW-003** | in the platform view | "NAME stopped working" | "This platform's page crashed. Router and your other platforms are fine." | Reload NAME; Go Home.
- **E-VIEW-004** | in the platform view | "NAME could not start" | "Router could not prepare this profile's storage for NAME." | Try again; Open data folder.

### Data and files
- **E-DATA-001** | banner at top of main area, dismissible | "Settings were reset" | "A settings file was damaged. Router saved a copy and restored the defaults. Your logins are not affected." | Open backups folder; Dismiss.
- **E-DATA-002** | banner | "A profile file was repaired" | "One profile's details could not be read. Router restored it from a safe copy or created a fresh one. Your logins may need to be entered again." | Dismiss.
- **E-DATA-003** | dialog | "This data is from a newer Router" | "These files were made by a newer version. To avoid damaging them, this version will not open them." | Quit; Open data folder.
- **E-DATA-004** | banner | "The platform list was restored" | "The platform list was damaged and has been replaced with the standard list." | Dismiss.
- **E-DISK-001** | banner | "Router cannot save changes" | "Your laptop is out of space or Windows blocked saving in the Router folder. You can keep using platforms, but settings will not be remembered." | Open data folder; Try again.

### Application
- **E-APP-001** | none (second launch) | existing window comes to front; no message.
- **E-APP-002** | dialog at start | "Router could not start properly" | "Something went wrong while starting. Router saved details to its log." | Copy details; Quit.

## 7.3 Empty and informational states

- Home with nothing open: no message needed.
- Platform sleeping: "NAME is sleeping. Click to wake."
- After clearing logins: toast "Saved logins cleared for NAME PROFILE."
- No profiles to switch to: switcher shows only "Add profile".

## 7.4 Handling rules for the builder

- **7.4.1** Each code is produced by exactly one condition; conditions are not reused for different problems.
- **7.4.2** Every code has an automated or scripted test in the acceptance list (file 08) that forces the condition and checks the visible wording.
- **7.4.3** Anything unexpected not in this catalogue is shown as E-APP-002-style generic message and logged, and the builder reports it so the catalogue can grow.
