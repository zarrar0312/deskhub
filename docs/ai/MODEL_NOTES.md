# Desk Hub Page 4 — Model Benchmark & Runtime Notes (`MODEL_NOTES.md`)

Measured on the owner's machine (`12th Gen Intel(R) Core(TM) i5-12500H`, `12` physical cores / `16` logical processors, `15.70 GiB` RAM, `Intel(R) Iris(R) Xe Graphics`, CPU inference) on **2026-12-15**.

## 1. Verified Release & Model Metadata (`catalog.lock.json`)

- **Ollama runtime (`v0.40.22`):** `ollama-windows-amd64.zip` (`1,771,674,009` bytes, MIT), SHA-256 `8c07d3b7cdc20d8d5a5e129b44f2001e1bd55a06623c448ddcfa91673103f0a8`, private install at `%APPDATA%\DeskHub\ai\engine\ollama\ollama.exe`.
- **`chat-default` (`qwen3:4b-instruct-2507-q4_K_M`):**
  - Registry manifest digest: `sha256:0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`
  - Model weights blob size: `2,497,280,480` bytes (`2,381.6 MiB`), Apache-2.0
  - Architecture: `qwen3`, `4.0B` `Q4_K_M`, `36` layers (`block_count`), `32` Q heads, `8` KV heads, `head_dim=128`, `262,144` native context
  - Capabilities: `["completion", "tools", "thinking"]`
  - Cold `READY` test (`AI-S-08`): **`3,205 ms`** -> `"READY"`
- **`vision-default` (`qwen3-vl:2b-instruct`):**
  - Registry manifest digest: `sha256:afc393e3572c` (manifest + `1,108.0 MB` + `822.5 MB` blobs verified)
  - Architecture: `qwen3vl`, `1.7B` `Q4_K_M` + vision projector, `28` layers, `8` KV heads, `head_dim=128`, `262,144` native context
  - Capabilities: `["completion", "vision", "tools"]`
  - Cold image test `"42"` (`AI-S-09`): **`27,236 ms`** -> `"42"`

## 2. Config A–D CPU Speed & KV Cache Benchmarks (`qwen3:4b-instruct-2507-q4_K_M`)

| Config | Threads (`num_thread`) | `num_ctx` | `flash_attention` | `kv_cache_type` | TTFT (ms) | Prompt Eval (ms) | Sustained (`tok/s`) | Ollama `/api/ps` Size (`MiB`) | Measured KV Delta (`MiB` vs base) |
|---|---|---|---|---|---|---|---|---|---|
| **A** | default | `4096` | `off` (`0`) | `f16` | `573` | `554.8` | `10.43` | `3,253.5 MiB` (`3,411,542,014 B`) | Baseline `f16` @ 4K (+`482.2 MiB` over Config B) |
| **B** | `6` (P-cores) | `4096` | `on` (`1`) | `q8_0` | `569` | `559.7` | `11.00` | `2,771.3 MiB` (`2,905,939,638 B`) | Compact `q8_0` @ 4K (`-482.2 MiB` saved vs A) |
| **C** | `6` (P-cores) | `8192` | `on` (`1`) | `q8_0` | `579` | `565.0` | `11.18` | `3,171.3 MiB` (`3,325,391,010 B`) | `+400.0 MiB` (`419,451,372 B`) for `+4096` tokens |
| **D** | `6` (P-cores) | `16384` | `on` (`1`) | `q8_0` | `571` | `560.3` | `11.16` | `3,799.3 MiB` (`3,983,896,738 B`) | `+1,028.0 MiB` vs 4K (`~100.0 MiB` / `1k` tokens) |

### KV Cache Math (Verified Formula + Empirical Confirmation)

From `/api/show` (`qwen3:4b-instruct-2507-q4_K_M`):
- `layers = 36`, `kv_heads = 8`, `head_dim = 128` -> `2 * 36 * 8 * 128 = 73,728` elements per token.
- Theoretical **`f16`** (`2 bytes/elem`): `147,456 B/token` = **`140.6 MiB / 1k tokens`**.
- Measured **`q8_0`** (`419,451,372 B / 4096 tokens = 102,405 B/token`): **`97.66 MiB / 1k tokens`** (`~100 MiB` / `1k` tokens).

## 3. Recommended Laptop Settings (`P1 -> P4`)

- Set **`OLLAMA_FLASH_ATTENTION=1`**, **`OLLAMA_KV_CACHE_TYPE=q8_0`**, **`num_thread=6`** (P-cores on `i5-12500H`), and **`OLLAMA_NUM_PARALLEL=1`** in Desk Hub's private spawn environment (`supervisor.js`).
- Default chat `num_ctx=4096` (`2.71 GiB` footprint, `~11.0 tok/s`, `~570 ms` warm TTFT), safely supporting expansion to `8192` (`3.10 GiB`) or `16384` (`3.71 GiB`) within Desk Hub's `8.0 GiB` conservative active laptop budget.
- Keep `vision-default` unloaded by default (`keep_alive: "2m"` when explicitly used) so chat models retain full memory headroom.

## 4. Network Fallback Note Verified on Machine

- Under proxied Windows environments where `SSL_CERT_FILE` / `NODE_EXTRA_CA_CERTS` provides a custom proxy root CA, Go's Windows TLS verifier in `ollama.exe` ignores `SSL_CERT_FILE`. `src/ai/engine/oci-pull.js` preserves strict TLS verification via Node `NODE_EXTRA_CA_CERTS`, verifies every OCI blob's SHA-256 byte-for-byte, and stores manifests/blobs in `%APPDATA%\DeskHub\ai\models\` without weakening TLS or disabling certificate validation.

## 5. P3 30-Task Tool-Calling Bake-Off (`qwen3:4b-instruct-2507-q4_K_M`, 2026-12-15)

- **Corpus:** `tests/ai-real/tool-bench-30.json` (10 single-tool, 8 multi-turn, 6 negative pure-chat, 6 edge cases).
- **Baseline run 1:** `24/30 (80.0%)` — identified 4 regex gaps in rule pre-selector (`current date`, `chat tabs`, `search memory`) and mental-math bypass on arithmetic.
- **Tuned run 2 (final):** **`29/30 (96.7%)`** — 100% pass on negative no-tool queries (`6/6`), `17/18` on single/multi-turn tool invocations, latency `~4.1–14.8s` per tool round-trip on CPU, `0` schema/Ajv crashes. Only `bench:25` (`"Calculate 100 / 0."`) answered mathematically directly instead of invoking `calculate` before dividing by zero.
- **40-prompt selector CI gate (`tests/fixtures/tool-selector-40.json`):** `>= 0.90` precision & recall, capped at `<= 5` candidate tools per turn.

