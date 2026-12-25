# BOX 1: Product Description of "Router" (working name)

**Purpose of this box:** describe WHAT the product is and exactly how every part looks and behaves. Nothing here says how to build it (that is Box 2, the Procedure Book) or how the builder must behave (that is Box 3, the Rule Book).

**Reading order for the builder (Antigravity):** read every file in this box fully, in order, before writing any code. Where this box is silent, do NOT invent: stop and ask the user, or apply the default stated in `08-acceptance-and-future.md` section 8.4.

## 0.1 Files in this box

| File | Contents |
|---|---|
| 00-INDEX.md | This file: dimension tree, numbering rules, glossary |
| 01-philosophy-and-definitions.md | Product, design, tool and building philosophy; definitions |
| 02-frontend-spec.md | Every screen, region, component, state, colour, size, shortcut |
| 03-profiles-and-sessions.md | Multi-profile behaviour and login separation |
| 04-backend-and-data.md | Modules, storage layout, file schemas, logging |
| 05-settings-spec.md | Every setting: key, type, default, effect |
| 06-platform-registry.md | Every platform: fields, addresses, navigation policy |
| 07-error-states-and-messages.md | Every failure, how it looks, the exact plain-English wording |
| 08-acceptance-and-future.md | Version 1 scope, acceptance tests, out-of-scope, future items, defaults for gaps |

## 0.2 Dimension tree (top level)

```
1  FRONT END (what the user sees and touches)
   1.1  Window and chrome
   1.2  Left navigation (control panel)
   1.3  Home screen (platform boxes)
   1.4  Open-platform strip (tabs that do not look like browser tabs)
   1.5  Platform view (the main centre area)
   1.6  Settings screens
   1.7  Profile picker and switcher
   1.8  Dialogs, toasts, empty states
   1.9  Theme, typography, spacing, motion
   1.10 Keyboard shortcuts and accessibility
2  BACK END (what the app itself stores and runs, no server)
   2.1  Profile manager
   2.2  Session isolation manager
   2.3  Platform registry loader
   2.4  Settings store
   2.5  View manager (loading, suspending, closing platform views)
   2.6  Navigation policy guard
   2.7  Logger
   2.8  Data maintenance (clear, reset, repair)
3  DATA (everything is local files)
   3.1  Root folder and subfolders
   3.2  File schemas
   3.3  Naming rules
4  PLATFORMS
   4.1  Registry fields
   4.2  Per-platform entries
   4.3  Sign-in behaviour
5  FAILURE HANDLING
   5.1  Error catalogue
   5.2  Wording rules
6  ACCEPTANCE AND FUTURE
```

## 0.3 Numbering rule
Every requirement has an ID: `<file number>.<section>.<item>`, for example `02-3.2`. Prompts written from this box must cite these IDs so any claim can be traced back and checked.

## 0.4 Glossary (short; full definitions in file 01)
- **Router**: the working name of the app.
- **Platform**: one official AI website (ChatGPT, Claude, and so on).
- **Platform view**: the embedded page of one platform inside the main area.
- **Profile**: a local identity (for example "Me", "Brother") with its own separate logins.
- **Session data**: cookies and local site storage of one profile.
- **Root folder**: the single folder on disk that holds all of Router's data.
- **Shell**: Router's own interface around the platform views.

## 0.5 Non-negotiable product lines (summary; repeated where relevant)
1. Router never types into, reads from, or scripts any platform page. The user does all typing and reading.
2. Router uses only official platform addresses.
3. Router never changes, wraps or imitates a platform's sign-in page, and always shows the real address of the page the user is on.
4. Router has no server, no account, no analytics, no network calls of its own.
5. Everything lives in one clearly named local folder.
