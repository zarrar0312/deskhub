# Desk Hub Page 4 — Licence & Resource Summary (`licences.md` / `resource-report.md`)

See [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md) for full SHA-256 digests, versions, and source URLs.

- **Proprietary / Copyleft Boundary (`D-ESPEAK`):** `kokoro-js@1.2.1` (pulls `espeak-ng` GPL-3.0 transitively) is NEVER bundled in the Windows installer; downloaded only into `%APPDATA%\DeskHub\ai\bin\kokoro\` on user action.
- **Permissive Core Binaries:** Ollama `v0.40.22` (MIT), `whisper.cpp` `b5907` (MIT), `opencode-ai@1.19.6` (MIT), `fastify` / `ajv` / `markdown-it` (MIT), `highlight.js` (BSD-3-Clause), `dompurify` (Apache-2.0 / MPL-2.0), `@ricky0123/vad-web@0.0.31` (ISC).
- **Hardware Resource Envelope:** Tested on `15.70 GiB` RAM i5-12500H laptop; 60% AI memory ceiling (`~9.4 GiB`) leaves >6 GB free for Windows + Desk Hub chat tabs. All child processes are stopped cleanly in `aiBridge.shutdown()` on `will-quit` and after 10 minutes idle.
