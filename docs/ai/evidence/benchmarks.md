# Desk Hub Page 4 — Measured Benchmarks (`benchmarks.md`)

| Metric | Target | Measured Result | Notes |
|---|---|---|---|
| Ollama Decode Speed (`qwen3:4b-instruct-2507-q4_K_M`, `q8_0` KV + flash attention) | `>= 6 tok/s` | **`11.00 - 11.18 tok/s`** | Exceeds CPU target on i5-12500H |
| Engine Readiness Cold Start (`p1-engine.slow.test.js`) | `<= 25 s` | **`3,429 ms` READY** | Private Ollama `v0.40.22` |
| Vision Inference (`qwen3-vl:2b-instruct`, synthetic `"42"` PNG) | Functional local OCR | **`30,665 ms`** (`"42"`) | CPU + Iris Xe |
| Tool-Calling Bake-off (`30` prompts) | `>= 85%` | **`29/30 (96.7%)`** | Single-turn + negative cases |
| Gate G6.1 Whisper STT RTF (`5.03 s` Kokoro `af_heart`) | `< 0.7` | **`0.315` (`1,583 ms`)** | `whisper-cli.exe` `b5907` |
| Gate G5.1 Open WebUI vs Track B | `<= 700 MB`, `<= 25 s` | **Failed (`1,821.7 MB`, `>60 s`)** -> Track B selected | Recorded in `docs/ai/DECISIONS.md` |
