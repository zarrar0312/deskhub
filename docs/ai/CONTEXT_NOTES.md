# Desk Hub Page 4 — Context Notes (`CONTEXT_NOTES.md`)

## Machine Baseline (2026-12-15, P1 Step 2)

- **OS:** Microsoft Windows 11 (`Microsoft Windows NT 10.0.26300.0`)
- **CPU:** `12th Gen Intel(R) Core(TM) i5-12500H` (`12` physical cores, `16` logical processors)
- **System RAM:** `16,858,296,320` bytes (`15.70 GiB`, ~16 GB)
- **GPU:** `Intel(R) Iris(R) Xe Graphics` (`2,147,479,552` bytes / `2.0 GiB` shared graphics memory; CPU-first inference)
- **Disk (`C:`):** `251,999,772,672` bytes (`234.69 GiB`) free (>= 15 GB required)
- **Project Runtimes:** Portable Node `v26.13.0`, npm `11.20.0`, Electron `45.2.3` (embedded Node `24.22.2` with `node:sqlite`), Vitest `5.1.0`, Playwright `1.65.0`
- **System Commands Check:** `git` present (`C:\Program Files\Git\cmd\git.exe`), `python` present (`Python314`), `uv` / `ollama` / `opencode` / `ffmpeg` not globally installed (no system Ollama conflict).
- **V1 Baseline Verification:** `scripts\test.cmd` -> `10 passed (10)` test files, `50 passed (50)` tests.

## Architecture Notes

- Four strict layers enforced across `src/ai/`: `ui -> gateway -> tools -> engine`.
- All local services bind exclusively to `127.0.0.1` (`ports.js`: 11500..11505).
- Per-run bearer token stored only in `%APPDATA%\DeskHub\ai\data\runtime.json` (never in git, never in renderer logs).
- `src/ai/tools/` holds pure capability units only; gateway handles tool selection and loops (`P2`/`P3`).
