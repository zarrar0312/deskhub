# Desk Hub Page 4 — Security & Privacy Verification (`security.md`)

1. **Loopback Socket Binding (`AI-Q-01`):** `assertLoopbackHost` enforces `127.0.0.1` only for ports `11500..11505`; `0.0.0.0`, `::`, and LAN IPs throw synchronously.
2. **Gateway Authentication (`AI-Q-02`):** Requests without `Authorization: Bearer <token>`, wrong Host (`evil.example` DNS rebinding), or wrong Origin receive `401`/`403` (`tests/unit/ai-gateway.test.js`).
3. **Zero Telemetry (`AI-Q-03`):** `DO_NOT_TRACK=1`, `OLLAMA_NO_CLOUD=1`, `OPENCODE_DISABLE_AUTOUPDATE=1`; Sentry/PostHog/Supabase are never initialized for Page 4.
4. **Secret Hygiene (`AI-Q-04`):** Per-run bearer token resides only in `%APPDATA%\DeskHub\ai\data\runtime.json` and main memory; `exportAiDataToZip` excludes `bearerToken`, and LTM extraction strips API keys, bearer strings, and password assignments.
5. **Prompt Injection & Tool Schema Validation (`AI-Q-05`):** User text containing fake `tool_call` JSON or `exec` instructions never invokes any tool (`tests/unit/ai-quality-security.test.js`).
6. **Work Mode Folder Guard (`AI-W-01..06`):** Rejects drive roots, Windows/system directories, UNC shares, `%APPDATA%\DeskHub`, and `..`/symlink escapes.
7. **Renderer XSS Protection (`AI-Q-07`):** `shared/markdown` strips `<img onerror>`, `<svg onload>`, and `href="javascript:"` via `DOMPurify`.
8. **Dependency Audit (`npm audit --omit=dev`, `AI-Q-11`):** Zero critical advisories (`0` in Page 4 AI packages `fastify`, `ajv`, `markdown-it`, `highlight.js`, `dompurify`, `@ricky0123/vad-web`). 8 high / 1 moderate transitive advisories sit inside V1's pre-existing `styled-components` (`postcss`) and `@clipkit/editor` (`zod`) dependencies (requiring upstream updates, no direct exposure in Local AI).
