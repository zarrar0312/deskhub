# Desk Hub Login Matrix (`docs/login-matrix.md`)

Records exact Desk Hub login architecture (S1 vs S2 vs S3) and observed/configured behavior across all 7 default platforms (`src/main/platform-registry.js`, `src/main/view-manager.js`, `src/main/oauth/sign-in-service.js`).

## 1. Identity Layer Separation
- **S1 (Desk Hub Account):** User signs in via `SignInModal` -> Supabase Auth PKCE (`signInWithOAuth` + `exchangeCodeForSession`) using either **Loopback** (`127.0.0.1:<port>/callback`, default OS browser) or **Built-in** (`BrowserWindow`, backup). Creates/unlocks the local Desk Hub account record + persistent container (`containers/<containerId>`, `ses.isPersistent() === true`). Does **not** automatically log into third-party AI websites.
- **S2 (Third-party site inside a pane):** User signs in on ChatGPT, Claude, DeepSeek, Grok, Perplexity, or Kimi inside that account's isolated container.
  - Non-Google popups (Apple, Microsoft, email OTP, passkey/magic-link popups in `authHosts`) stay inside Desk Hub sharing the pane's `contents.session` so `window.opener` and session cookies are preserved.
  - Google popups or `accounts.google.com` 403 / `disallowed_useragent` blocks do **not** trigger S1; instead Desk Hub shows the calm over-pane recovery card with **Use email instead**, **Open this site in my browser**, and **Paste sign-in link** (HTTPS allowlisted URLs only).
- **S3 (Gemini / Google):** Gemini (`gemini.google.com`) authenticates directly via `accounts.google.com`. If Google allows embedded rendering for the user's device, cookies persist inside the chosen account container; if Google returns `disallowed_useragent` / 403 / blocked title, the over-pane recovery card appears.

## 2. Per-Platform Matrix

| Platform | Start URL | Allowed Hosts | Non-Google Popup / Email Flows (S2) | Google Sign-In Handling inside Pane |
|---|---|---|---|---|
| **ChatGPT** | `https://chatgpt.com/` | `chatgpt.com`, `openai.com` | Email login, Apple (`appleid.apple.com`), Microsoft (`login.microsoftonline.com`, `login.live.com`) allowed in pane / child popup sharing container session | `accounts.google.com` popup/rejection caught -> over-pane panel (`Use email instead` / `Open this site in my browser` / `Paste sign-in link`) |
| **Claude** | `https://claude.ai/` | `claude.ai`, `anthropic.com` | Email magic-link / SSO stays in pane; pasted `https://claude.ai/...` callback loads in pane container | `accounts.google.com` popup/rejection caught -> over-pane panel |
| **Gemini** | `https://gemini.google.com/` | `gemini.google.com`, `google.com` | Google account site itself (S3) | Loads inside container if permitted by Google; on `disallowed_useragent` / 403 shows over-pane panel with `Open this site in my browser` |
| **DeepSeek** | `https://chat.deepseek.com/` | `deepseek.com` | Email / phone code login stays in pane container | `accounts.google.com` popup/rejection caught -> over-pane panel |
| **Grok** | `https://grok.com/` | `grok.com`, `x.ai` | Email / X / Apple (`appleid.apple.com`) allowed in pane / child popup sharing container session | `accounts.google.com` popup/rejection caught -> over-pane panel |
| **Perplexity** | `https://www.perplexity.ai/` | `perplexity.ai` | Email magic-link / Apple (`appleid.apple.com`) allowed in pane / child popup sharing container session | `accounts.google.com` popup/rejection caught -> over-pane panel |
| **Kimi** | `https://www.kimi.com/` | `kimi.com`, `moonshot.cn` | Phone / email / QR code login stays in pane container | `accounts.google.com` popup/rejection caught -> over-pane panel |

## 3. Supabase Redirect URL Requirement (Loopback Method A)
For live external browser loopback sign-in (`127.0.0.1:<ephemeralPort>/callback`), the Supabase project Dashboard (`Authentication -> URL Configuration -> Redirect URLs`) must include wildcard **`http://127.0.0.1:*/**`** (or `http://127.0.0.1:*/callback`). Otherwise Supabase falls back to its default Site URL (`http://localhost:3000`).
