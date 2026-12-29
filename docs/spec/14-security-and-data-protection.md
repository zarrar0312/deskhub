---
file: 14-security-and-data-protection.md
purpose: Security rules for storage, encryption, authentication tokens, Electron hardening, IPC, updates, and files.
depends_on: [00]
last_updated: 2026-12-29
---

# 14. Security and Data Protection

## 1. Objective
DeskHub is a local app, but it holds sign-in sessions, account details, AI conversations, and it opens remote websites. A coding agent must not introduce avoidable weaknesses.

## 2. Threat model (short)
| Threat | Example | Primary control |
|---|---|---|
| Lost or stolen laptop | Someone reads files from disk | Encrypt secrets at rest; OS credential protection |
| Other local user or app reads app files | Malware as a different user | Windows DPAPI via `safeStorage`; restrictive file locations |
| Malware running as the same user | Can call the same OS APIs | Limit what is stored; this risk cannot be fully removed; say so |
| XSS or malicious page in the renderer | Remote site script tries Node access | Context isolation, sandbox, no Node in renderers, CSP |
| Malicious IPC message | Compromised renderer calls main process | Validate every IPC input and sender |
| Malicious update | Tampered installer | HTTPS, code signing, signature and hash verification |
| Supply chain | Bad npm package or skill | Pin versions, audit, review new dependencies |
| Untrusted notification content | HTML or links in server text | Render as text; allowlist links |

## 3. Decision register
| ID | Decision | Value | Status |
|---|---|---|---|
| SEC-01 | Encrypt sensitive data at rest with AES-256-GCM | yes | [PROPOSED] (owner asked for encryption and SHA-256-class algorithms) |
| SEC-02 | SHA-256 is used for integrity checks only | yes | [PROPOSED] |
| SEC-03 | DeskHub does not store passwords; Google OAuth handles identity | yes | [PROPOSED] (matches current Supabase plus Google design) |
| SEC-04 | Session tokens stored via Electron `safeStorage` | yes | [PROPOSED] |
| SEC-05 | Encrypt the local SQLite AI database | not now | [OPEN] needs an owner decision; see section 6 |
| SEC-06 | Electron hardening checklist enforced | section 5 | [PROPOSED] |

## 4. Cryptography rules
1. Never write your own cryptography. Use Node's built-in `crypto` module.
2. Encryption: AES-256-GCM. Key: 32 random bytes from `crypto.randomBytes(32)`. IV (nonce): 12 random bytes from `crypto.randomBytes(12)`, new for every encryption, never reused with the same key. Store the 16-byte authentication tag. Reject data when the tag check fails.
3. Stored envelope (JSON): `{ "v": 1, "alg": "A256GCM", "iv": "<base64>", "tag": "<base64>", "ct": "<base64>" }`. The `v` field allows future key or algorithm changes.
4. Key protection: the data key is itself encrypted with `safeStorage.encryptString` and stored; it is never written in plain text, hardcoded, logged, or committed.
5. SHA-256 (`crypto.createHash("sha256")`) is for integrity (verifying a downloaded file against a published hash) and for non-secret identifiers. It is not encryption, and it is not suitable for passwords.
6. If a password hash is ever required (it is not today), use Argon2id with OWASP's current minimum parameters; adding that dependency needs approval.
7. Random values for tokens or IDs use `crypto.randomUUID()` or `crypto.randomBytes`, never `Math.random`.
8. Constant-time comparison for secrets: `crypto.timingSafeEqual`.

## 5. Electron hardening checklist (verify each in `src/main/main.js` and every `BrowserWindow`, `WebContentsView`, or `webview`)
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`; no `allowRunningInsecureContent`; no `enableRemoteModule`.
- Preload scripts expose a minimal, named API through `contextBridge`; never expose `ipcRenderer` itself or the raw `fs`.
- Every `ipcMain.handle` validates argument types and values, and verifies the sender: `event.senderFrame.url` belongs to the app's own origin or file.
- `webContents.setWindowOpenHandler` denies by default; allowed external links open through `shell.openExternal` only after validating that the URL parses and its protocol is `https:` (and an allowlist where possible).
- `will-navigate` and `will-redirect` blocked for unexpected origins.
- A Content Security Policy that forbids inline scripts and `eval`; `img-src` allows `self` and `data:` only as needed; `connect-src` lists only the Supabase project and the notification endpoint.
- `session.setPermissionRequestHandler` denies camera, microphone, geolocation, notifications from remote sites unless the owner approves a specific platform.
- Remote platform surfaces (chatgpt.com and others) must run in separate partitions (for example `persist:platform-<id>`), with no privileged preload. REPORT how platforms are embedded today (task T0). Treat this as the highest-risk area.
- Do not load remote code into a privileged window.

## 6. Storage rules
- Secrets (tokens, keys): only through `safeStorage`; first check `safeStorage.isEncryptionAvailable()`; if false, do not fall back to plain text; ask the user to retry or store nothing.
- Honest limit: `safeStorage` on Windows uses DPAPI. It protects against other users and offline disk access, not against malware running as the same user.
- JSON stores: keep the atomic write pattern (`src/main/json-store.js`); never store tokens there unencrypted.
- SQLite (`node:sqlite`): currently unencrypted. SEC-05: do not change it now. Options to present to the owner: (a) leave as is and document the risk, (b) encrypt sensitive columns with the AES-GCM envelope, (c) full-database encryption with a different engine. Provide a recommendation and cost; wait for approval.
- Files the app creates live under `app.getPath("userData")`. Never write secrets to the project directory.
- Logging: never log tokens, authorization headers, or full email addresses; mask emails as `a***@domain.com`.

## 7. Avatar and file inputs
- File chosen via `dialog.showOpenDialog` in the main process (never let the renderer read arbitrary paths).
- Allow only png, jpg, jpeg, webp; maximum 5MB; verify magic bytes (PNG `89 50 4E 47`, JPEG `FF D8 FF`, WebP `RIFF....WEBP`) rather than trusting the extension; decode with `nativeImage`; re-encode to PNG at 256 x 256; discard the original; strip metadata by re-encoding.

## 8. Updates
- Download only over HTTPS. Use electron-builder's updater (`electron-updater`) which verifies hashes listed in the update manifest, and sign Windows builds with a code-signing certificate for production.
- Never execute a downloaded file that has not passed signature or hash verification.
- Update notices in the panel are information only; installing is a separate, user-confirmed action (15).

## 9. Dependency and skill hygiene
- `npm audit --omit=dev` before reporting dependency work; report high and critical findings.
- Commit lockfiles; pin exact versions for new dependencies.
- Read third-party agent skills and scripts before enabling them (done in setup).

## 10. Reference URLs
- Electron security checklist: https://www.electronjs.org/docs/latest/tutorial/security
- Electron context isolation: https://www.electronjs.org/docs/latest/tutorial/context-isolation
- Electron safeStorage: https://www.electronjs.org/docs/latest/api/safe-storage
- Electron IPC security: https://www.electronjs.org/docs/latest/tutorial/ipc
- Electron updates and auto update: https://www.electronjs.org/docs/latest/tutorial/updates and https://www.electron.build/auto-update
- Node crypto: https://nodejs.org/api/crypto.html
- OWASP Cryptographic Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP Top Ten: https://owasp.org/www-project-top-ten/
- Supabase PKCE flow: https://supabase.com/docs/guides/auth/sessions/pkce-flow

## 11. Acceptance criteria
- A grep of the repo finds no plaintext token or key (`Select-String -Pattern 'eyJ|sk-|secret|apikey' -Path src -Recurse`; review each hit; do not print the values in the report).
- Hardening checklist table in the report: each item with file and line, pass or fail.
- Round-trip test: encrypt, decrypt, tamper one byte, confirm decryption fails.
- IPC handlers added by a task validate input (shown in the diff).

## 12. Boundaries
Always: least privilege; validate inputs; fail closed.
Ask first: any new dependency for security; weakening any checklist item; storing new categories of personal data; network endpoints.
Never: disable `webSecurity`, `contextIsolation`, or the sandbox; use `eval`; interpolate untrusted text into HTML; commit secrets; invent crypto; store passwords.

## 13. Out of scope
Penetration testing; server-side hardening of Supabase (owner's separate project).
