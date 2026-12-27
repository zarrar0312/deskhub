# Desk Hub Page 5 — Connector Feasibility & Owner Setup Guide (`09` STEP 1)

**Verified:** 2026-12-27 against official provider documentation.
**Status:** STEP 1 complete (documentation & feasibility only; **stopped before code until owner confirms choices and provides Client IDs**).

---

## 1. Feasibility Summary (All 10 Connectors)

All 10 connectors are **FEASIBLE** for a Windows Electron desktop app without shipping confidential client secrets (`Obsidian` uses local folder selection; `GitHub` uses Device Flow; the remaining 8 use OAuth 2.0 Authorization Code + PKCE via system browser).

* **Loopback reuse note:** Desk Hub already has `src/main/oauth/loopback-server.js` binding strictly to `127.0.0.1` on an OS-assigned port with path `/callback` (also validating `localhost:<port>` in the `Host` header). Connectors that support dynamic loopback ports (`Google x4`, `Microsoft x2`) reuse `http://127.0.0.1:<port>/callback` or `http://localhost:<port>/callback`. Connectors requiring pre-registered exact ports (`Linear`, `Slack`) will pass an explicit fixed localhost port into the shared loopback listener.

| # | Connector | Auth Flow | Client Secret Needed? | Exact Redirect URI | Smallest Least-Privilege Scopes | App Review / Caveats & Limits | Docs Verified |
|---|---|---|---|---|---|---|---|
| 1 | **Gmail** | Google OAuth 2.0 + PKCE (system browser, loopback) | Desktop client ID (plus optional Desktop client secret treated as **non-confidential** per Google Installed App docs; omit or confirm per Desktop client behavior) | `http://127.0.0.1:<port>/callback` | `https://www.googleapis.com/auth/gmail.readonly` (read) + `https://www.googleapis.com/auth/gmail.send` (approved send only) | **Unverified / Testing mode:** max **100 test users**, and **refresh tokens expire in 7 days**. `gmail.readonly` is **Restricted** (public release requires Google OAuth Verification + annual CASA Tier 2/3 security assessment). | https://developers.google.com/identity/protocols/oauth2/native-app |
| 2 | **Google Calendar** | Google OAuth 2.0 + PKCE (system browser, loopback) | Same single Google Desktop client | `http://127.0.0.1:<port>/callback` | `https://www.googleapis.com/auth/calendar.events` (read + create/edit events; avoid full `calendar` admin scope) | **Sensitive** scope. While Testing: **100 test-user cap** + **7-day refresh token expiry**. Public release requires Google Sensitive Scope Verification. | https://developers.google.com/workspace/calendar/api/auth |
| 3 | **Google Drive** | Google OAuth 2.0 + PKCE (system browser, loopback) | Same single Google Desktop client | `http://127.0.0.1:<port>/callback` | `https://www.googleapis.com/auth/drive.file` (per-file access only; NEVER full `drive`) | **Non-sensitive/Recommended per-file scope** (narrowest possible Drive scope), avoiding full CASA restricted-scope review. Testing mode still enforces **100 test-user cap** and **7-day refresh token expiry**. Note: `drive.file` only sees files created by Desk Hub or explicitly picked by the user via Picker. | https://developers.google.com/workspace/drive/api/guides/api-specific-auth |
| 4 | **Google Docs** | Google OAuth 2.0 + PKCE (system browser, loopback) | Same single Google Desktop client | `http://127.0.0.1:<port>/callback` | `https://www.googleapis.com/auth/drive.file` (or `documents` only if editing unpicked Docs — using `drive.file` avoids Sensitive `documents` scope if opened/created via Desk Hub) | Shares the Drive per-file visibility rule (`drive.file` sees Desk Hub–created or user-picked Docs). Avoid full `drive` / `documents` unless later needed. | https://developers.google.com/workspace/docs/api/how-tos/authorizing |
| 5 | **Outlook Mail** | Microsoft Entra ID v2.0 Auth Code + PKCE (Public Client) | **No** (`Mobile and desktop applications` public client) | `http://localhost` (Entra accepts dynamic loopback ports for desktop redirects; callback path `/callback`) | `offline_access`, `Mail.Read`, `Mail.Send` (Delegated Microsoft Graph permissions) | No Microsoft verification blocker for personal use/multi-tenant public clients unless requesting org-admin consent scopes; Publisher Verification recommended if distributing publicly. | https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow |
| 6 | **OneDrive** | Microsoft Entra ID v2.0 Auth Code + PKCE (Public Client) | **No** (same Microsoft Entra Public Client as Outlook) | `http://localhost` (dynamic port `/callback`) | `offline_access`, `Files.Read` (add `Files.ReadWrite` only if approved write is enabled) | Delegated Graph scopes only; shares Microsoft app registration with Outlook Mail. | https://learn.microsoft.com/en-us/onedrive/developer/rest-api/getting-started/graph-oauth |
| 7 | **GitHub** | OAuth 2.0 Device Authorization Grant (`POST /login/device/code` -> poll `/login/oauth/access_token`) | **No** (`client_secret` NOT used in Device Flow) | None (user enters short code at `https://github.com/login/device`) | Minimal: `repo` only if private repos needed, else `public_repo` + `read:user` (or `read:org` read-only) — confirm read-first before adding write | Must enable **"Enable Device Flow"** in GitHub OAuth App settings. Default polling interval >= 5s (`slow_down` adds +5s); code expires in 15 min. | https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow |
| 8 | **Linear** | OAuth 2.0 + PKCE (system browser) | **Optional (confirmed feasible)** — Linear `/oauth/token` accepts `code_verifier` without `client_secret` | Fixed exact URI required, e.g. `http://127.0.0.1:48712/callback` (exact port & path match required by Linear) | `read` (start read-only; add `write` / `issues:create` later only when approved write actions are built) | Redirect URI must match registered URL **byte-for-byte including port**. Verify PKCE toggle/public client behavior in test; requires fixed loopback port rather than random port 0. | https://linear.app/developers/oauth-2-0-authentication |
| 9 | **Slack** | OAuth v2 + PKCE (system browser) | **No** (public client) | Fixed exact URI required, e.g. `http://localhost:48713/callback` (`http://localhost:<fixedPort>/callback`) | **User scopes ONLY (`user_scope`)** — e.g. `channels:read`, `channels:history`, `groups:read`, `im:read`, `users:read`, plus `chat:write` only on approved send. **Bot `scope` must be empty.** | **WARNING:** (1) Turning on PKCE/Public Client in Slack App settings is **ONE-WAY / irreversible**. (2) Localhost redirects **cannot** use bot scopes (`user_scope` only). (3) **Token rotation mandatory:** access tokens expire in **12h**, **refresh tokens expire in 30 days** (must reconnect or rotate before expiry). | https://docs.slack.dev/authentication/installing-with-oauth |
| 10 | **Obsidian** | Local Vault Folder Picker (`dialog.showOpenDialog`) | None | None | OS folder read/write inside user-chosen vault directory only (path-traversal guarded) | Local only; no external API, no app review, no token expiry. | Local filesystem (`electron` dialog + `fs.promises`) |

---

## 2. Unverified-App Limits While Developing & Before Public Verification

### Google (`Gmail`, `Calendar`, `Drive`, `Docs`)
While your Google Cloud OAuth Consent Screen publishing status is **Testing** (unverified):
1. **100-user lifetime cap:** Only manually added **Test users** (up to 100 Google accounts) can complete sign-in.
2. **7-day refresh token expiration:** Google automatically expires refresh tokens issued in Testing mode after **7 days** (for any non-trivial / sensitive / restricted scopes). Users will see state `expired (Reconnect)` weekly until the app is published and verified.
3. **Unverified warning screen:** Publishing without verification displays Google's *"Google hasn't verified this app"* interstitial (and blocks restricted scopes cleanly above small caps).
4. **`gmail.readonly` Restricted Scope:** Releasing Gmail read access publicly requires passing Google OAuth Verification **plus** an annual paid **CASA (Cloud Application Security Assessment)** Tier 2/3 security audit.
5. **`drive.file` advantage:** Because Desk Hub uses `drive.file` instead of `drive`, Drive & Docs stay in the lowest-friction per-file scope tier (only files created by Desk Hub or explicitly selected by the user are accessible).

### Slack
1. **One-way PKCE opt-in:** Do not enable PKCE on a production Slack app you also need confidential server secrets for — enabling PKCE converts the app permanently to a public client. Create a dedicated Desk Hub Slack App if needed.
2. **30-day refresh lifetime:** Even with active rotation, if unused for >30 days (or past absolute refresh expiry rules), Slack prompts the user to reconnect calmly.

---

## 3. Click-by-Click Owner Registration Checklist

> **Security rule:** Never paste any `client_secret` from GitHub, Linear, Slack, Microsoft Entra, or third-party confidential apps into Desk Hub, `.env`, or git. For Desk Hub's connectors, only **Client IDs** are needed (except Google Desktop OAuth if your Desktop client JSON includes Google's non-confidential `client_secret`; confirm in STEP 2 whether Google returns it for your project's Desktop client).

### A. Google (One Project Covers All 4: Gmail, Calendar, Drive, Docs)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your project (or create one for Desk Hub Connectors — keep Supabase web-login client untouched).
2. Enable these 4 APIs under **APIs & Services -> Library**:
   - **Gmail API**
   - **Google Calendar API**
   - **Google Drive API**
   - **Google Docs API**
3. Go to **Google Auth platform -> Branding / Audience**:
   - Set **User Type** to **External**.
   - Keep **Publishing status** as **Testing** during development and add your test Gmail accounts under **Test users** (up to 100).
4. Go to **Google Auth platform -> Data Access (Scopes)** and add:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/drive.file`
5. Go to **Google Auth platform -> Clients -> Create Client**:
   - Application type: **Desktop app** (NOT Web application).
   - Name: `Desk Hub Connectors (Desktop)`.
6. Copy the generated **Google Desktop Client ID** (`*.apps.googleusercontent.com`) -> map to `google.clientId` below.

---

### B. Microsoft Entra ID (One App Covers Both: Outlook Mail & OneDrive)
1. Open [Microsoft Entra admin center](https://entra.microsoft.com/) -> **Identity -> Applications -> App registrations -> New registration**.
2. Name: `Desk Hub Connectors`.
3. Supported account types: **Accounts in any organizational directory and personal Microsoft accounts (Multi-tenant and personal Microsoft accounts)**.
4. Redirect URI:
   - Platform: select **Mobile and desktop applications** (Public client).
   - URI: type `http://localhost` (Entra ID permits dynamic loopback ports on `http://localhost` for desktop apps).
5. Click **Register**.
6. Under **Authentication -> Advanced settings**, verify **Allow public client flows** if applicable (no client secret created; delete none needed).
7. Under **API permissions -> Add a permission -> Microsoft Graph -> Delegated permissions**, add:
   - `offline_access`
   - `User.Read`
   - `Mail.Read`
   - `Mail.Send`
   - `Files.Read`
8. Copy **Application (client) ID** from the Overview page -> map to `microsoft.clientId` below.

---

### C. GitHub (Device Flow)
1. Open [GitHub Developer Settings -> OAuth Apps](https://github.com/settings/developers) -> **New OAuth App**.
2. Application name: `Desk Hub`.
3. Homepage URL: `https://github.com/zarrar0312` (or Desk Hub repo URL).
4. Authorization callback URL: `http://127.0.0.1/callback` (required form field, unused during Device Flow).
5. Uncheck / do NOT distribute any **Client Secret** — you do **NOT** generate or ship a secret in Desk Hub.
6. Scroll down on the app's settings page and check **Enable Device Flow**, then **Update application**.
7. Copy the **Client ID** -> map to `github.clientId` below.

---

### D. Linear (PKCE + Fixed Localhost Callback)
1. Open Linear **Workspace Settings -> API -> OAuth Applications -> New OAuth application**.
2. Name: `Desk Hub`.
3. Callback URLs: add **`http://127.0.0.1:48712/callback`** (exact port `48712` and path `/callback`).
4. Public / PKCE: ensure **Public** / PKCE flow is enabled so `client_secret` is omitted at `/oauth/token`.
5. Copy the **Client ID** -> map to `linear.clientId` below.

---

### E. Slack (PKCE + Fixed Localhost Callback + User Scopes Only)
> **Warning before clicking:** Enabling PKCE on a Slack app is **one-way / irreversible**.
1. Open [Slack API Apps](https://api.slack.com/apps) -> **Create New App -> From scratch** (`Desk Hub`).
2. Go to **OAuth & Permissions**:
   - Opt into **PKCE** / Public Client support when prompted (or in OAuth & Permissions configuration; confirm this is a dedicated desktop app).
   - Under **Redirect URLs**, add **`http://localhost:48713/callback`** (exact fixed port `48713`) and click **Save URLs**.
   - Under **User Token Scopes** (leave **Bot Token Scopes** empty!), add smallest scopes:
     - `channels:read`, `channels:history`, `groups:read`, `im:read`, `users:read` (and `chat:write` only if approved message sending is enabled).
3. Under **Basic Information -> App Credentials**, copy ONLY the **Client ID** (never copy Client Secret) -> map to `slack.clientId` below.

---

### F. Obsidian (No Registration Needed)
- No Client ID or login required. Inside Desk Hub STEP 3, clicking **Connect** on Obsidian opens Windows' folder picker so the user selects their vault folder directly.

---

## 4. Where Each Client ID Goes (Planned STEP 2 Config File)

Once you share your Client IDs and approve `"go"` for STEP 2, all public OAuth Client IDs will live in a single non-secret config module (`src/main/connectors/connector-config.js`, packaged cleanly with no secrets; any missing `clientId` causes that connector to render calmly as **`Not set up`** rather than failing):

| Config Field | Provider / Connectors Covered | Example Format | Secret Required? |
|---|---|---|---|
| `google.clientId` | Gmail, Google Calendar, Google Drive, Google Docs | `1234567890-abc....apps.googleusercontent.com` | Optional Desktop value only (never Confidential Web secret) |
| `microsoft.clientId` | Outlook Mail, OneDrive | `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` (GUID) | **No** (Public client) |
| `github.clientId` | GitHub | `Iv1....` or `Ov23li...` | **No** (Device flow) |
| `linear.clientId` (+ port `48712`) | Linear | `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` | **No** (PKCE public) |
| `slack.clientId` (+ port `48713`) | Slack | `1234567890123.1234567890123` | **No** (PKCE public) |
| `obsidian` | Obsidian | Local vault folder picked per user in `safeStorage` / connector store | **No** |
