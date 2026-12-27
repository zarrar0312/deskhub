# Desk Hub-

**Desk Hub** is a privacy-first Windows desktop application (`Electron` + `React` + `Vite` + `Fastify`) for running multiple AI chat platforms side by side under isolated local account containers, alongside a local, offline-capable AI workspace powered by a private Ollama runtime.

All user data, account containers, conversation history, captured threads, and local AI state stay on the user's machine. There is no telemetry, no remote user-data database, and no script/CSS injection into third-party websites.

---

## Core Capabilities

### 1. Multi-Account Web Workspace (`Toolbox` & `Tool Explorer`)
- **Supported Default Platforms:** ChatGPT, Claude, Gemini, DeepSeek, Grok, Perplexity, Kimi, plus custom HTTPS platforms added via Toolbox (`+`).
- **Strict Session Isolation:** Each Desk Hub account gets its own persistent Chromium partition (`containers/<containerId>`) alongside ephemeral Guest containers wiped on close/exit. Cookies and storage never mix across accounts.
- **VS Code-Style Split Panes & Tabs:** Horizontal and vertical splits (up to 4 visible columns with horizontal stage scrolling), per-split tab strips, drag-and-drop pane assignment, full-state `Ctrl+Z` / `Ctrl+Y` undo & redo, shortcut customization, and long-press/middle-button scrolling in Desk Hub scroll regions.
- **Read-Only Chat Capture & Library (`Captures` & `Downloads`):** Captures active conversations into local Markdown, saves platform downloads automatically, and opens items in built-in viewers/editors (Text via `@tiptap/react`, Image via `react-filerobot-image-editor`, Video via `@clipkit/editor` + FFmpeg wrapper) with multi-format export.

### 2. Supabase-Centric Authentication & Recovery
- **S1 (Desk Hub Identity):** Routes Google authentication through Supabase Auth (`@supabase/supabase-js`, PKCE flow) using only a Project URL and Publishable Key (`src/main/oauth/supabase-config.js`):
  - **Method A (Loopback — Default):** Binds a one-shot `127.0.0.1:<port>/callback` listener with `/ping` health verification and opens the OS default browser.
  - **Method B (Built-in — Backup):** Opens a temporary non-persistent `BrowserWindow` and falls back calmly if Google refuses embedded authentication.
- **S2 / S3 (In-Pane Platform Logins):**
  - Keeps non-Google login popups (Microsoft, Apple, SSO, email magic links) inside the pane's account container (`window.opener` and session preserved).
  - Catches in-pane Google sign-in blocks (`disallowed_useragent` / HTTP `403`) with a recovery overlay offering **Use email instead**, **Open this site in my browser**, and **Paste sign-in link** (HTTPS allowlisted). See [docs/login-matrix.md](docs/login-matrix.md).

### 3. Local AI Workspace (`Local AI`)
- **Private Local Engine (`127.0.0.1:11500` & Gateway `127.0.0.1:11501`):** Manages a local Ollama binary and Fastify gateway (`node:sqlite` + FTS5 persistence for conversations, LTM notes, artifacts, and usage metrics).
- **Dynamic Chat Model Picker & Live RAM Readout:** Populates per-chat model selection dynamically from Ollama `/api/tags` + `/api/show` capabilities (excluding speech and embedding-only models) and polls live `/api/ps` memory usage (`AI models: X.X GB`).
- **Sandboxed AI Web Browser (`ai-browser`):** Isolated non-persistent `WebContentsView` with zero preloads, no `executeJavaScript`, strict SSRF/DNS/private-IP blocking, 5 gateway browser tools (`browser_open`, `browser_search`, `browser_read`, `browser_click`, `browser_back`), Chrome DevTools Protocol (`Accessibility.getFullAXTree` + `DOM.getBoxModel`) element interaction, `<page_content untrusted="true">` prompt-injection wrapping, 20 s action timeout, and a right-side viewer panel with **Stop**.
- **Work Mode, Speech & Vision:** Supports gated workspace file editing with checkpoint/diff review (`monaco-editor`, `@xterm/xterm`), local speech dictation/TTS, and local vision attachments.

### 4. AI Models & Extensions Manager (`Page 5`)
- Curated flat catalog of 18 size-sorted local Ollama models (`src/ai/models/catalog.page5.json`) with search and capability filters (`All`, `Downloaded`, `Coding`, `Reasoning`, `Tools`, `Vision`).
- Hardware compatibility analysis via `llmfit --json system` (or OS fallback) explicitly excluding integrated/unified GPUs from dedicated VRAM (`need = sizeGB * 1.15 + 1.0`), `5 GB` free disk headroom enforcement, single-file FIFO download queue with cancel/retry, and safe removal.
- Planned extension sections (`MCP servers`, `Skills`, `Plugins`, `Connectors`) clearly marked `Later`.

---

## Project Architecture

```text
deskhub/
├── assets/                  # Application icon (icon.ico)
├── docs/                    # Authentication & platform behavior matrix
├── scripts/                 # Windows cmd wrappers (env, dev, test, build-exe, clean)
├── src/
│   ├── ai/
│   │   ├── config/          # Loopback ports, paths, memory & timeout limits
│   │   ├── engine/          # Private Ollama installer, supervisor, OCI pull & HTTP client
│   │   ├── gateway/         # Fastify server, 9-stage pipeline, SQLite store, tool loop, IPC bridge
│   │   ├── memory/          # FTS5 Long-Term Memory retrieval & extraction
│   │   ├── models/          # Catalog, Page 5 model queue, hardware fit (llmfit), RAM budget
│   │   ├── speech/          # Local STT & TTS wrappers
│   │   ├── tools/           # Pure read-only & sandboxed browser capability tools
│   │   ├── ui/              # Chat controller helpers, markdown sanitizer, audio recorder
│   │   ├── vision/          # Image preparation for multimodal models
│   │   └── work/            # Local work checkpoints & folder guards
│   ├── main/                # Electron main process, session containers, OAuth, WebContentsViews, IPC
│   ├── preload/             # Sandboxed contextBridge API (window.deskhub)
│   ├── renderer/            # React 19 UI (screens, components, state reducer, CSS tokens)
│   └── shared/              # Constants, IPC channels, error catalogue, shortcuts, markdown helpers
└── tests/
    ├── unit/                # Vitest unit & integration suites
    ├── shell-e2e/           # Playwright + Electron UI, auth, isolation & browser E2E suites
    ├── ai-real/             # Slow live-Ollama verification suites
    ├── fixtures/            # Isolation & tool selector test fixtures
    ├── quality/             # Prompt quality evaluation cases
    └── screenshots/         # Visual regression screenshots
```

Layer boundaries in `src/` are enforced with `dependency-cruiser` (`.dependency-cruiser.cjs`), and renderer/view security invariants (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, no CSS injection, IPC channel parity) are enforced in `tests/unit/security-and-catalogue.test.js`.

---

## Requirements & Setup (Windows)

- **OS:** Windows 10 / 11 (x64)
- **Node.js:** `26.13.0` (`package.json` enforces `engines.node`)
- **Electron:** `45.2.3`
- **Vite:** `8.3.6` / **React:** `19.3.1`

> Note: The repository ships `scripts/env.cmd`, which configures local tool paths (`tools\node` if present) and workspace-local temp/cache folders (`.cache/`). If using a global Node `26.13.0` installation instead of `tools\node`, run `npm install` cleanly at the project root.

### Supabase Redirect URL Requirement (For Live Google Loopback Sign-In)
In your Supabase Dashboard (**Authentication -> URL Configuration -> Redirect URLs**), include:
- `http://127.0.0.1:*/**` (or `http://127.0.0.1:*/callback`)

---

## Common Commands

```cmd
:: Install dependencies
npm install

:: Build renderer bundle and launch Electron app
npm run dev

:: Build renderer only
npm run build:renderer

:: Run full Vitest unit test suite
npx vitest run --testTimeout=15000 --maxWorkers=2

:: Verify architecture layer rules (dependency-cruiser)
npx depcruise src --config .dependency-cruiser.cjs

:: Run Playwright Electron E2E checks (example suites)
node tests\shell-e2e\auth-01-e2e.test.js
node tests\shell-e2e\account-selection.test.js
node tests\shell-e2e\ai-browser-e2e.test.js
node tests\shell-e2e\page5-and-visual-audit.test.js

:: Package Windows installers into release\ (NSIS Setup + Portable .exe)
npm run dist
```

Or use the Windows helper scripts:
- `scripts\dev.cmd`
- `scripts\test.cmd`
- `scripts\build-exe.cmd`
- `scripts\clean.cmd`

---

## Security & Privacy Rules

- **No Remote User Storage:** Account metadata, containers, chat history, captures, and memory stay local (`%USERPROFILE%\Documents\Deskhub` or fallback `%LOCALAPPDATA%\Deskhub`).
- **No Secret Leakage:** `src/main/oauth/supabase-config.js` only holds the Supabase Project URL and public Publishable Key (`sb_publishable_...`). No Google Client Secret or Supabase `service_role` key is stored in the codebase.
- **Process Sandboxing:** Renderer and platform views run with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. Platform views never load preload scripts.
