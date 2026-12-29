---
file: 16-accounts-and-authentication.md
purpose: Multi-account behavior on top of Supabase Auth with Google OAuth, Add account, Log out, avatar change, and offline caching of profile data.
depends_on: [00, 10, 11, 14]
last_updated: 2026-12-29
---

# 16. Accounts and Authentication

## 1. Objective
Show which account is active, list every signed-in account, switch between them, add another, log out, and change the profile picture, all consistent with the current Supabase and Google OAuth (PKCE) implementation.

## 2. Context (from the audit)
- Auth: `@supabase/supabase-js` 2.120.0; Google OAuth with PKCE; `src/main/oauth/sign-in-service.js` uses the OS browser with a loopback listener on 127.0.0.1, with a built-in BrowserWindow fallback.
- supabase-js manages one active session at a time. Showing several accounts therefore requires the app to store each account's session itself and swap the active one.

## 3. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| A-10 | UI shows all signed-in accounts and which is current | yes | [LOCKED] |
| A-11 | "Add account" button beside "Log out" | yes | [LOCKED] |
| A-12 | Avatar can be changed through the system file explorer | yes | [LOCKED] |
| A-13 | Clicking another account row switches to it | yes | [PROPOSED] (implied by a list of accounts) |
| A-14 | Multi-account storage model | an encrypted SessionVault keyed by user id | [OPEN] confirm that real multi-account is wanted now, or show only one row until the backend exists |
| A-15 | Log out scope | current account only; then activate the next account, or the signed-out state if none | [OPEN] |
| A-16 | Confirmation before Log out | none | [OPEN] |
| A-17 | Avatar storage | local only, 256 x 256 PNG in userData | [PROPOSED] (offline-first) |
| A-18 | Cache Google profile name, email, picture locally at sign-in | yes | [PROPOSED] (so the UI works offline) |

## 4. SessionVault design (if A-14 is confirmed)
1. Data: for each account store `{ userId, email, displayName, avatarPath, session: { access_token, refresh_token, expires_at } }`.
2. Encrypt the whole vault with the AES-GCM envelope from 14, with the data key protected by `safeStorage`. Plain tokens never touch disk.
3. Listen to `supabase.auth.onAuthStateChange`; whenever a session is created or refreshed, write the new tokens into the vault entry for that user. Refresh tokens rotate, so stale stored tokens will fail.
4. Switch: save the current session to its entry, then call `supabase.auth.setSession({ access_token, refresh_token })` for the target account, then update the active account id and the UI.
5. Add account: run the existing OAuth flow with the Google parameter `prompt=select_account` so Google shows the account chooser (`signInWithOAuth({ provider: "google", options: { queryParams: { prompt: "select_account" } } })`, adapted to how `sign-in-service.js` builds the URL). On success, add or update the vault entry and make it active.
6. Log out: `supabase.auth.signOut({ scope: "local" })`, remove that vault entry (and its cached avatar if the user chooses), then activate the next account or show signed-out UI.
7. Never keep tokens in renderer memory longer than needed; the renderer receives only profile fields (name, email, avatar URL, current flag) through IPC.

If the owner prefers to wait: render the dropdown with the real current account only (one row) and mark the multi-account vault as a later task. Do not fake additional accounts in production code. Test fixtures with several accounts live only in tests and a dev-only flag.

## 5. Avatar change flow
1. Renderer asks main over IPC: `profile:chooseAvatar`.
2. Main shows `dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Images", extensions: ["png","jpg","jpeg","webp"] }] })`.
3. Validate size and magic bytes (14 section 7).
4. Decode with `nativeImage.createFromPath`, crop to a centered square (`image.crop`), resize to 256 x 256, encode PNG, write to `app.getPath("userData")/avatars/<userId>.png`.
5. Return the new avatar as a `data:` URL or through a custom protocol registered with `protocol.handle`; update pill, dropdown, and list row.
6. Do not upload to Supabase unless the owner approves [OPEN].
7. Cancel (dialog closed) changes nothing.

## 6. Offline behavior
- Profile name, email, and the Google picture are cached at sign-in (A-18) so the pill and dropdown render offline.
- A signed-in account stays signed in offline; token refresh is retried when online.
- If a refresh fails permanently (revoked), mark that account "Sign in again" in the list (13px muted) and do not crash.

## 7. Reference URLs
- Supabase auth sessions: https://supabase.com/docs/guides/auth/sessions
- Supabase `setSession`: https://supabase.com/docs/reference/javascript/auth-setsession
- Supabase `onAuthStateChange`: https://supabase.com/docs/reference/javascript/auth-onauthstatechange
- Supabase `signOut`: https://supabase.com/docs/reference/javascript/auth-signout
- Supabase sign in with Google: https://supabase.com/docs/guides/auth/social-login/auth-google
- Google OAuth `prompt` parameter: https://developers.google.com/identity/protocols/oauth2/openid-connect#authenticationuriparameters
- Electron dialog: https://www.electronjs.org/docs/latest/api/dialog
- Electron nativeImage: https://www.electronjs.org/docs/latest/api/native-image
- Electron protocol.handle: https://www.electronjs.org/docs/latest/api/protocol

## 8. Acceptance criteria
- With two test accounts: switching changes the pill name, dropdown profile block, and the Check marker within 300ms and without a reload.
- Log out removes only the current account; the next account becomes active; with none left the signed-out state shows.
- Add account opens the Google chooser (not an automatic sign-in as the same account).
- Avatar change: a 6MB file and a renamed .txt file are rejected with a clear inline message in the dropdown; a valid PNG updates all three places and survives restart.
- Offline launch shows names and avatars of all accounts.
- No token appears in logs, the renderer, or plain-text files (14).

## 9. Boundaries
Always: main process owns tokens; validate IPC; encrypt the vault.
Ask first: A-14, A-15, A-16, uploading avatars, changing the OAuth redirect or scopes.
Never: expose tokens to the renderer; store passwords; fake accounts in production; remove the current PKCE flow.

## 10. Out of scope
Account deletion, email change, profile page (the Profile button is inactive until Settings is designed).
