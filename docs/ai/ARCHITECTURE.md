# Desk Hub Page 4 — Local AI Architecture (`ARCHITECTURE.md`)

## 1. Four-Layer Architecture (Enforced by `dependency-cruiser`)

```
[Renderer UI: AiChatPage, AiWorkPanel, AiDataDrawer, HomeGrid, PlatformScreen]
                                |  (IPC via preload window.deskhub.ai.*)
[Main IPC Bridge: ipc-bridge.js + ipc-work-and-data.js]
                                |
[Layer 3: Gateway & Services]
  - Fastify HTTP/SSE Gateway (127.0.0.1:11501, per-run bearer token)
  - 9-stage pipeline (normalise -> route -> selectTools -> recall -> buildPrompt -> budget -> call -> toolLoop -> finish)
  - node:sqlite + FTS5 (conversations, messages, artifacts, ltm_notes, usage_stats)
  - Vision (EXIF strip + 4MB guard), LTM (250-token cap + secret filter), Work (folder-guard, approvals, checkpoints, opencode-adapter)
                                |
[Layer 2: Tools]                |
  - Pure capabilities: get_time, calculate, clipboard_read, list_open_chats, read_capture, list_downloads, search_ltm
                                |
[Layer 1: Engine]
  - Private Ollama v0.40.22 (127.0.0.1:11500, OLLAMA_NO_CLOUD=1, DO_NOT_TRACK=1)
  - Private Speech binaries: whisper.cpp b5907 (STT), kokoro-js@1.2.1 (TTS, user-downloaded), @ricky0123/vad-web (VAD)
  - Private Work agent CLI: opencode-ai@1.19.6 (user-downloaded, isolated config -> 127.0.0.1:11501/v1)
```

## 2. Security & Privacy Boundaries
- All HTTP listeners bind strictly to `127.0.0.1` (ports `11500..11505`).
- Per-run 256-bit bearer token lives only in main-process memory and `%APPDATA%\DeskHub\ai\data\runtime.json`, never passed to the renderer or ZIP exports.
- Account isolation: Local AI runs under `This computer` (`containerId: 'local-ai'`, `requiresAccount: false`), separate from web platform account partitions.
- Zero telemetry: `DO_NOT_TRACK=1`, `OLLAMA_NO_CLOUD=1`, `OPENCODE_DISABLE_AUTOUPDATE=1`; Sentry/PostHog/Supabase are never initialized for Page 4.
