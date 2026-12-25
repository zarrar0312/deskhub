# Desk Hub Page 4 — Decisions Log (`DECISIONS.md`)

Records architectural, model, licence, and P0 default decisions with dates and evidence.

## 1. Open-Questions Defaults Confirmed (`P0 §14`, 2026-12-15)

| # | Area | Chosen Default | Status | Notes |
|---|---|---|---|---|
| Q1 | Ollama install | App-private in `%APPDATA%\DeskHub\ai\engine\ollama\` | Active (P1) | Standalone `ollama-windows-amd64.zip` (`v0.40.22`), never modifies user PATH or user Ollama |
| Q2 | Models storage | `%APPDATA%\DeskHub\ai\models\` (configurable in P4) | Active (P1) | Passed only in spawned `ollama` child env (`OLLAMA_MODELS`), never global env |
| Q3 | Low/Medium vs High chat models | Low/Medium share `qwen3:4b-instruct-2507-q4_K_M`; High offers `qwen3:4b-thinking-2507-q4_K_M` download | Active (P1/P4) | Verified on `ollama.com/library/qwen3/tags` |
| Q4 | Effort levels | Expose `Low / Medium / High` in Page 4 host bar | Active (P4/P5) | — |
| Q5 | Maximum thinking length | 10-minute keep-alive (`num_ctx=4096` to start) | Active (P4) | Tuned per P1/P4 budget |
| Q6 | Vision on CPU | Default OFF (offer toggle/load on attach), auto-unload after 2 min | Active (P4/P7) | — |
| Q7 | Long-term memory | Default ON, opt-out toggle in Settings > Memory | Active (P7) | Local SQLite FTS5 + post-filter secret regexes |
| Q8 | Voice features | Dictation ON, Call Mode ON when Kokoro + VAD ready | Active (P6) | Zero auto-mic outside explicit push/call |
| Q9 | Speech speed vs naturalness | `kokoro-onnx` (`af_heart`) default (`D-ESPEAK` evaluated in P6) | Active (P6) | No GPL-3.0 code bundled without owner approval |
| Q10 | Work mode first-use | Confirm project folder (`folderGuard`) + per-action approvals (YOLO OFF) | Active (P8) | Shadow-git checkpoints enabled |
| Q11 | Privacy & security | Never share with cloud, telemetry disabled, `127.0.0.1` + bearer token | Active (P0–P10) | Sentry/PostHog/Supabase never wired to AI |
| Q12 | Theme & look | Inherit Desk Hub shell theme tokens | Active (P5/P8/P9) | OWUI tested under Gate G5.1 |
| Q13 | Memory share with V1 webviews | Shared `60%` active budget / `25%` headroom; V1 tabs sleep after background idle | Active (P4/P7) | Conservative 8 GB floor on 16 GB Windows laptop |
| Q14 | Auto-update | Defer self-updater; record `UPDATING.md` manually | Active (P10) | Owner manual checklist line remains open at release |

## 2. Module & Runtime Decisions (P1 Baseline, 2026-12-15)

- **Main-process / AI module format (`CJS .js` under `src/ai/`):** Existing Desk Hub runs Electron `45.2.3` (embedded Node `24.22.2`), Vitest `5.1.0` (`tests/unit/**/*.test.js`), and static security checks scanning `.js`/`.jsx` in `src/`. Implementing `src/ai/` as clean modular CommonJS `.js` files (strictly `< 300` lines per file) guarantees direct execution in both Electron main and Vitest without build drift, passes existing static guard checks seamlessly, and satisfies `dependency-cruiser` layer boundaries.
- **SQLite engine:** Checked Electron embedded Node (`v24.22.2`) and portable Node (`v26.13.0`) — built-in `node:sqlite` (`DatabaseSync` + `WAL` + `FTS5`) works natively without requiring C++ native addon rebuilds against Electron's ABI. Wrapper in `src/ai/memory/` / `src/ai/gateway/` will use `node:sqlite` cleanly (with optional `better-sqlite3` compatibility if ever installed).
- **Avoid forbidden identifier substring (`security-and-catalogue.test.js`):** V1 test `never contains the working name "Router" anywhere in src/` forbids PascalCase `Router` in any file under `src/`. All AI routing helpers use camelCase `routeRequest` / `gatewayRoute` so V1 invariants stay 100% intact.

## 3. Items Requiring Owner Decision (Non-Blocking During Build, Highlighted in Reports)

- **`D-OWUI` (`P0 §5.1`, `P5` Gate G5.1 MEASURED 2026-12-15 -> Track B chosen):**
  - Measured `open-webui` in isolated `uv` Python 3.11 venv (`%APPDATA%\DeskHub\ai\runtime\owui`):
    - Install size: `1,821.7 MB` (`<= 2.5 GB` pass, 248 packages incl. `torch 2.15.0`, `chromadb`, `faster-whisper`)
    - Startup readiness: **`> 60,000 ms` timeout (`passTime: false` vs `<= 25,000 ms` gate)** — generated `.webui_secret_key` and fetched `sentence-transformers/all-MiniLM-L6-v2` from `huggingface.co` during boot!
  - Outcome per `P5`: Gate G5.1 failed (`> 60s > 25s`, plus undesirable runtime external download). Switched cleanly to **Track B** (Desk Hub's native React Chat Workspace powered by `src/shared/markdown/` with `markdown-it` + `highlight.js` + `DOMPurify`), eliminating `1.82 GB` overhead, cutting startup to `< 1s`, inheriting Desk Hub's exact light/dark theme with zero branding conflict, and making zero network calls at boot.
- **`D-ESPEAK` (`P0 §5.1`, `P6`):** `espeak-ng` is `GPL-3.0`; never bundled unless owner approves or clean Kokoro phonemizer alternative is confirmed in P6.
- **Pinned release checksums & P1–P8 benchmarks:** Recorded in `THIRD_PARTY_LICENSES.md` and `MODEL_NOTES.md` for owner verification.
