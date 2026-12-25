# Desk Hub Page 4, P8b & P11 — Test Results (`test-results.md`)

| Suite | Scope | Status | Evidence |
|---|---|---|---|
| Architecture Check (`npx depcruise src --config .dependency-cruiser.cjs`) | 167 modules / 424 deps (`ui -> gateway -> tools -> engine`) | PASS | `0 violations` |
| Renderer Production Build (`npm run build:renderer`) | Vite production bundle + lazy Monaco & xterm chunks | PASS | `✓ built` |
| Unit Test Suite (`scripts/test.cmd`) | V1 security/accounts/stores + P1–P11 + P8b suites (`29` files, `114` tests) | PASS | `29/29 files`, `114/114 tests` |
| Live `@slow` Ollama + Gateway Suite (`vitest.ai-real.config.js`) | P1 READY & Vision, P2 SSE stream, P3 tool calling, P7 LTM/ZIP & P8 checkpoint | PASS | `4/4 files`, `8/8 tests` |
| Gate G6.1 Speech Benchmark (`p6_bench.js`) | Kokoro `af_heart` 5.03 s WAV -> `whisper-cli.exe` (`ggml-base.en.bin`) | PASS | `1,583 ms`, `RTF = 0.315 < 0.7` |
| Electron E2E (`local-ai-workspace.test.js`) | Toolbox Local AI, Speed Meter, 360px/1280px Call Screen, Work guard, split `+` Local AI, vertical split snap | PASS | `E2E_LOCAL_AI_PASS`, [page4-local-ai.png](./page4-local-ai.png) |
| Electron E2E (`account-selection.test.js` & `checklist-bugs.test.js`) | V1 account isolation, UUID lookup, Settings tabs | PASS | `pageErrors: 0` |
