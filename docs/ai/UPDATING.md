# Desk Hub Page 4 — Updating Runtimes & Models (`UPDATING.md`)

1. **Ollama Engine (`src/ai/engine/installer.js`):** Bump `PINNED_OLLAMA.version`, `url`, and `sha256` together, then run `tests/unit/ai-installer.test.js` and `tests/ai-real/p1-engine.slow.test.js`.
2. **Whisper STT (`src/ai/speech/stt/installer.js`):** Bump `PINNED_WHISPER` tag, archive SHA-256, and `ggml-base.en.bin` SHA-256 together, then verify Gate G6.1 (`RTF < 0.7`).
3. **Kokoro TTS & OpenCode CLI (`src/ai/speech/tts/index.js`, `src/ai/work/opencode-adapter.js`):** Update pinned npm version strings (`kokoro-js@1.2.1`, `opencode-ai@1.19.6`), clear `%APPDATA%\DeskHub\ai\bin\{kokoro,opencode}` for clean re-install verification, and update `THIRD_PARTY_LICENSES.md`.
4. **Model Catalog (`src/ai/models/catalog.js`):** Keep `chat-default`, `chat-high`, `vision-default`, and `embed-default` digests pinned after benchmarking KV cache footprint (`kv-estimator.js`).
