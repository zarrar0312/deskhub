# Desk Hub Page 4 — Third-Party Licenses (`THIRD_PARTY_LICENSES.md`)

Notice log for all open-source engines, binaries, models, and npm/Python packages added for Page 4 (`Local AI Workspace`).

| Component | Version / Tag | Source URL | Size | SHA-256 / Digest | Licence | Shipped / User-Downloaded | Notes |
|---|---|---|---|---|---|---|---|
| `ollama-windows-amd64.zip` | `v0.40.22` | `https://github.com/ollama/ollama/releases/download/v0.40.22/ollama-windows-amd64.zip` | `1.65 GB` | `sha256:8c07d3b7cdc20d8d5a5e129b44f2001e1bd55a06623c448ddcfa91673103f0a8` | MIT | Downloaded by user / setup to `%APPDATA%\DeskHub\ai\engine\ollama\` | Official standalone zip; verified on GitHub releases 2026-12-15; never modifies system PATH |
| `qwen3:4b-instruct-2507-q4_K_M` | `2507-q4_K_M` | `https://ollama.com/library/qwen3/tags` | `2.5 GB` | `0edcdef34593` (registry digest prefix; exact digest recorded on pull) | Apache-2.0 | Downloaded into `%APPDATA%\DeskHub\ai\models\` | Default Chat model (Low / Medium effort), 256K native context |
| `qwen3-vl:2b-instruct` | `latest` (`2b-instruct`) | `https://ollama.com/library/qwen3-vl/tags` | `1.9 GB` | `afc393e3572c` (registry digest prefix; exact digest recorded on pull) | Apache-2.0 | Downloaded into `%APPDATA%\DeskHub\ai\models\` | Default Vision model (Text + Image input), 256K native context |
| `qwen3:4b-thinking-2507-q4_K_M` | `2507-q4_K_M` | `https://ollama.com/library/qwen3/tags` | `2.5 GB` | `359d7dd4bcda` (registry digest prefix) | Apache-2.0 | Optional on High effort | Offered via Model Manager when user selects High effort |
| `fastify` | `^5.x` | `https://www.npmjs.com/package/fastify` | npm | npm lockfile | MIT | Yes (`node_modules`) | Local `127.0.0.1:11501` AI Gateway HTTP/SSE server (P2) |
| `ajv` & `ajv-formats` | `^8.x` / `^3.x` | `https://www.npmjs.com/package/ajv` | npm | npm lockfile | MIT | Yes (`node_modules`) | JSON Schema validation for Tool Registry & tool loop (P2/P3) |
| `markdown-it` | `^14.x` | `https://www.npmjs.com/package/markdown-it` | npm | npm lockfile | MIT | Yes (`node_modules`) | Shared Markdown renderer (P2/P5) |
| `highlight.js` | `^11.x` | `https://www.npmjs.com/package/highlight.js` | npm | npm lockfile | BSD-3-Clause | Yes (`node_modules`) | Syntax highlighting for Markdown code blocks (P5) |
| `dompurify` | `^3.x` | `https://www.npmjs.com/package/dompurify` | npm | npm lockfile | Apache-2.0 / MPL-2.0 | Yes (`node_modules`) | Sanitizes rendered Markdown HTML against XSS (P5) |
| `dependency-cruiser` | `^17.x` | `https://www.npmjs.com/package/dependency-cruiser` | npm | npm lockfile | MIT | No (dev only) | Enforces 4-layer `ui -> gateway -> tools -> engine` architecture rules (P2) |
| `whisper-bin-x64.zip` & `ggml-base.en.bin` | `b5907` | `https://github.com/ggml-org/whisper.cpp/releases/tag/v1.7.6` | `148 MB` (model) | verified in `stt/installer.js` | MIT | User-downloaded to `%APPDATA%\DeskHub\ai\bin\whisper\` | Local STT dictation (`whisper-cli.exe`), Gate G6.1 RTF `0.315` (P6) |
| `kokoro-js` | `1.2.1` | `https://www.npmjs.com/package/kokoro-js` | on-demand | npm verified | Apache-2.0 (`espeak-ng` GPL-3.0 transitively) | **User-downloaded only** (`D-ESPEAK`) to `%APPDATA%\DeskHub\ai\bin\kokoro\` | Local neural TTS (`af_heart`); never bundled in Desk Hub installer (P6) |
| `@ricky0123/vad-web` | `0.0.31` | `https://www.npmjs.com/package/@ricky0123/vad-web` | npm | npm lockfile | ISC | Yes (`node_modules`) | Voice Activity Detection for Call Mode (P6) |
| `opencode-ai` | `1.19.6` | `https://www.npmjs.com/package/opencode-ai` | on-demand | npm verified | MIT | User-downloaded to `%APPDATA%\DeskHub\ai\bin\opencode\` | Work Mode coding agent harness routed through `127.0.0.1:11501/v1` (P8) |
| `monaco-editor` | `0.58.0` | `https://www.npmjs.com/package/monaco-editor` | npm | npm lockfile | MIT | Yes (`node_modules`, lazy-loaded) | Side-by-side & inline diff viewer inside Work Review Panel (`P8b`) |
| `@xterm/xterm` | `6.0.0` | `https://www.npmjs.com/package/@xterm/xterm` | npm | npm lockfile | MIT | Yes (`node_modules`, lazy-loaded) | Read-only terminal tile output viewer inside Work Review Panel (`P8b`) |
