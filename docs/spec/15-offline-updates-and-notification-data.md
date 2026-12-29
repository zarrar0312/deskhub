---
file: 15-offline-updates-and-notification-data.md
purpose: Data model, fetch schedule, caching, offline behavior, and validation for notifications and update checks.
depends_on: [00, 09, 14]
last_updated: 2026-12-29
---

# 15. Offline, Updates, and Notification Data

## 1. Objective
DeskHub works fully offline. When a connection exists, it fetches update information and shows it in the notification panel. Offline, it shows the last cached notifications and never errors loudly.

## 2. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| DATA-01 | App is offline-first; updates are the only online feature | yes | [LOCKED] |
| DATA-02 | Notifications carry updates from a server | yes | [LOCKED] |
| DATA-03 | Local events (for example a model finishing a download) also appear | no for now | [OPEN] data model supports it via `source` |
| DATA-04 | Source of the feed | a read-only Supabase table `app_notifications` | [OPEN] the owner already uses Supabase; endpoint is not decided |
| DATA-05 | Fetch triggers | app launch (3s after start), the Refresh button, every 6 hours while running | [PROPOSED] |
| DATA-06 | Cache | JSON file in the existing json-store, keep newest 100 | [PROPOSED] |
| DATA-07 | Network timeout and retry | 10s timeout; exponential backoff 5s, 10s, 20s up to 5min; stop after the next trigger | [PROPOSED] |
| DATA-08 | Failure UX | silent; footer shows "Last checked HH:MM" from the last success | [PROPOSED] |

## 3. Notification record
```json
{
  "id": "string, unique, stable (UUID)",
  "source": "remote | local",
  "type": "app-update | info | warning | download",
  "title": "string, 1-80 chars, plain text",
  "body": "string, 0-400 chars, plain text",
  "createdAt": "ISO 8601 UTC",
  "expiresAt": "ISO 8601 UTC or null",
  "url": "https URL or null",
  "readAt": "ISO 8601 UTC or null (local only, never sent to server)"
}
```
Validation (manual, no new dependency): reject records with missing id, title over 80 chars, unknown type (map to "info"), non-https url (set to null), or `createdAt` that does not parse. Trim and collapse whitespace. Render as text only (never HTML).

## 4. Behavior
- Load cache at startup; render immediately; fetch in the background after 3s.
- Merge by `id` (remote wins on content; local `readAt` is preserved). Drop expired items. Keep the newest 100.
- `lastCheckedAt` is saved only after a successful fetch. Show it in the panel footer (09).
- Use conditional requests (ETag) if the endpoint supports it to save bandwidth.
- Refresh button (08) triggers the same function with a 700ms minimum visible spin.
- Network checks use the app's HTTP client in the main process, not the renderer; the renderer reads data over IPC.
- Do not poll when the window is minimized for more than 30 minutes (resume on restore). [PROPOSED]

## 5. App update notices
- A notice of type `app-update` may include a `version` in the body text and a `url` to the release page.
- Installing an update is a separate flow handled by the updater (14 section 8); the notification only informs.
- Compare versions with a semver comparison; do not parse by string order.

## 6. Reference URLs
- Supabase JS select: https://supabase.com/docs/reference/javascript/select
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Electron net module: https://www.electronjs.org/docs/latest/api/net
- electron-updater: https://www.electron.build/auto-update
- HTTP ETag: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/ETag
- Semantic Versioning: https://semver.org/

## 7. Acceptance criteria
- Disable the network, launch the app: it opens, shows cached notifications, no dialog, no console error.
- Enable the network, press Refresh: items merge; the footer time updates; unread dot reflects new items.
- A malformed record in the feed is skipped without crashing.
- A server response containing `<script>` in the title renders as literal text.
- Cache never exceeds 100 items.

## 8. Boundaries
Always: validate; render as text; keep working offline.
Ask first: endpoint choice; analytics of any kind; push notifications; local-event notifications.
Never: send `readAt` or any user data to the server; block startup on the network; show error toasts for background checks.

## 9. Out of scope
Building the server or the Supabase table (owner's task); push or OS-level notifications.
