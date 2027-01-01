# Third-Party Licenses (`THIRD_PARTY_LICENSES.md`)

Tracks every third-party library used by Desk Hub (`editors.md` section 7, `remaining-checklist.md` section 9.7).

| Library | Version | Licence | Licence Source | Where Used | Ships in Installer |
|---|---|---|---|---|---|
| `react` | `19.3.1` | MIT | https://github.com/facebook/react/blob/main/LICENSE | Shell UI (`src/renderer/`) | Yes |
| `react-dom` | `19.3.1` | MIT | https://github.com/facebook/react/blob/main/LICENSE | Shell UI (`src/renderer/`) | Yes |
| `@tiptap/react` | `3.35.1` | MIT | https://github.com/ueberdosis/tiptap/blob/main/LICENSE | Text Editor (`D1`) | Yes |
| `@tiptap/starter-kit` | `3.35.1` | MIT | https://github.com/ueberdosis/tiptap/blob/main/LICENSE | Text Editor (`D1`) | Yes |
| `tiptap-markdown` | `0.9.0` | MIT | https://github.com/aguingand/tiptap-markdown/blob/main/LICENSE | Markdown round-trip (`D1`) | Yes |
| `react-filerobot-image-editor` | `5.0.0-beta.159` | MIT | https://github.com/scaleflex/filerobot-image-editor/blob/master/LICENSE | Image Editor (`D2`, beta status noted) | Yes |
| `react-konva` | `19.2.3` | MIT | https://github.com/konvajs/react-konva/blob/master/LICENSE | Filerobot peer dependency | Yes |
| `styled-components` | `6.1.19` | MIT | https://github.com/styled-components/styled-components/blob/main/LICENSE | Filerobot peer dependency | Yes |
| `@clipkit/editor` | `1.2.0` | Apache-2.0 | https://github.com/clipkit-video/clipkit | Video Editor (`D3`) | Yes |
| `@clipkit/protocol` | `1.4.0` | Apache-2.0 | https://github.com/clipkit-video/clipkit | Video timeline schema (`D3`) | Yes |
| `@clipkit/runtime` | `1.5.2` | BSL-1.1 | `node_modules/@clipkit/runtime/LICENSE` (non-competing production use permitted) | ClipKit compositor (`D3`) | Yes |
| `electron` | `45.2.3` | MIT | https://github.com/electron/electron/blob/main/LICENSE | Desktop shell (`src/main/`) | Yes |
| `vite` | `8.3.6` | MIT | https://github.com/vitejs/vite/blob/main/LICENSE | Renderer bundler | No (dev only) |
| `@vitejs/plugin-react` | `6.2.1` | MIT | https://github.com/vitejs/vite-plugin-react/blob/main/LICENSE | JSX transform | No (dev only) |
| `vitest` | `5.1.0` | MIT | https://github.com/vitest-dev/vitest/blob/main/LICENSE | Unit/integration tests | No (dev only) |
| `@playwright/test` | `1.65.0` | Apache-2.0 | https://github.com/microsoft/playwright/blob/main/LICENSE | E2E tests | No (dev only) |
| `electron-builder` | `26.18.1` | MIT | https://github.com/electron-userland/electron-builder/blob/main/LICENSE | Windows installer packaging | No (dev only) |
| `Inter` (Regular 400 latin & latin-ext `.woff2` from `@fontsource/inter@6.0.1`) | `6.0.1` | SIL OFL-1.1 | `src/renderer/assets/fonts/INTER-OFL-LICENSE.txt` | Top search bar font (`src/renderer/assets/fonts/`) | Yes (bundled locally, no CDN) |
| `@fontsource-variable/inter` | `6.0.1` | SIL OFL-1.1 | `node_modules/@fontsource-variable/inter/LICENSE` | Shell UI variable typeface (`src/renderer/main.jsx`, spec `04`) | Yes (bundled locally, no CDN) |
| `@phosphor-icons/react` | `2.1.10` | MIT | `node_modules/@phosphor-icons/react/LICENSE` | Phase 1 top bar, notification panel, profile icons (spec `06`) | Yes |
| `@phosphor-icons/core` (bundled SVGs) | Spec pack | MIT | `src/renderer/assets/icons/LICENSE-phosphor.txt` | Home redesign UI icons (`src/renderer/assets/icons/`) | Yes |
| `Inter` & `Inter Display` static TTFs | Spec pack | SIL OFL-1.1 | `src/renderer/assets/fonts/LICENSE-Inter.txt` | Home redesign typeface (`src/renderer/assets/fonts/`) | Yes (bundled locally, no CDN) |
| `@lobehub/icons-static-svg` (built-in AI platform SVGs) | `1.107.0` | MIT | https://github.com/lobehub/lobe-icons | Bundled logos in `src/renderer/assets/platforms/` (trademarks belong to owners) | Yes |
| Simple Icons (`chess-com.svg`) | Spec pack | CC0-1.0 | https://github.com/simple-icons/simple-icons | Bundled `chess.com` logo in `src/renderer/assets/platforms/` | Yes |
| FFmpeg (LGPL external CLI) | System / user-supplied | LGPL-2.1+ | https://ffmpeg.org/legal.html | Video trim/export via `ffmpeg-wrapper.js` (`D3`) | Separate binary if bundled |

---

## Page 5 Plugins (`08`) — STEP 1 Library Verification (Audited 2026-12-27)

Verification only (`npm install` NOT run yet). All versions, licences, unpacked sizes, sub-dependencies, offline behaviour, and security advisories were checked via npm registry, OSV (`api.osv.dev`), and NVD/CVE advisories before installation.

| Plugin | Library | Current / Latest npm | Licence (Package & Key Direct Sub-Deps) | Unpacked Size | Offline Safe? | Security Advisories & Owner Action | Source |
|---|---|---|---|---|---|---|---|
| 1. Markdown writer | `markdown-it` | `15.1.0` installed / `15.2.2` latest | MIT (direct sub-deps: MIT, BSD-2-Clause; `argparse@2.0.1` is `PSF-2.0`, permissive BSD/MIT-compatible) | `2.04 MB` (`15.2.2`) | Yes | 0 OSV vulns on `15.1.0` & `15.2.2` | https://github.com/markdown-it/markdown-it |
| 2. PDF maker | Electron `webContents.printToPDF` | `45.2.3` already installed | MIT | Built-in | Yes | Covered by existing `electron@45.2.3` | https://github.com/electron/electron |
| 3. Slide maker | `pptxgenjs` | `4.0.1` (`2025-06-26`) | MIT (direct sub-deps: MIT, ISC; `jszip` is dual `(MIT OR GPL-3.0-or-later)` — MIT option elected) | `2.48 MB` | Yes | 0 OSV vulns; no active core CVEs | https://github.com/gitbrent/PptxGenJS |
| 4. Spreadsheet maker | `write-excel-file` *(owner-approved replacement for flagged `exceljs@4.4.0`)* | `4.1.23` (`2026-12-22`) | MIT | `2.29 MB` | Yes | 0 OSV vulns | https://github.com/catamphetamine/write-excel-file |
| 5. Word export | `docx` | `9.21.0` (`2026-12-24`) | MIT (all direct sub-deps: MIT) | `20.36 MB` | Yes | 0 OSV vulns | https://github.com/dolanmiu/docx |
| 6. Read PDF | `pdfjs-dist` | `6.5.438` (`2026-11-01`) | Apache-2.0 (0 direct deps) | `35.87 MB` | Yes (disable PDF JS via `enableScripting: false`) | 0 OSV vulns (`CVE-2026-16633` patched in `>=6.2.108`) | https://github.com/mozilla/pdf.js |
| 6. Read DOCX | `mammoth` | `1.13.1` (`2026-12-05`) | BSD-2-Clause (`jszip` MIT elected; `argparse` `PSF-2.0`; rest BSD-2-Clause / MIT) | `1.60 MB` | Yes | 0 OSV vulns (`CVE-2025-11849` fixed `>=1.11.0`; `CVE-2026-105219` fixed `>=1.12.3`) | https://github.com/mwilliamson/mammoth.js |
| 6. Read DOCX (HTML->MD) | `turndown` | `7.2.5` (`2026-11-04`) | MIT (`@mixmark-io/domino` is `(BSD-2-Clause AND MIT)`) | `0.18 MB` | Yes | 0 OSV vulns; no active core CVEs | https://github.com/mixmark-io/turndown |
| 6. Read PPTX / XLSX | `officeparser` | `8.9.1` (`2026-12-17`) | MIT (`fflate`, `file-type`, `@xmldom/xmldom` MIT; `pdfjs-dist`, `tesseract.js` Apache-2.0) | `36.28 MB` | **Yes when `ocr: false` (default)** — note `tesseract.js` tries remote CDN for `.traineddata` ONLY if `ocr: true` without local `langPath`; keep `ocr: false` (matches rule to report scanned PDFs as *"scanned page, no text found"*). | 0 OSV vulns on `8.9.1` | https://github.com/harshankur/officeParser |
| 7. Diagram maker | `mermaid` | `13.0.0` (`2026-12-16`) | MIT (37 direct `@mermaid-js/*` sub-deps: all MIT) | `15.95 MB` | **Yes when configured** — import local npm bundle with `securityLevel: 'strict'` and local system CSS `fontFamily` (no remote CDN fonts). | 0 OSV vulns (`13.0.0` is above `10.9.8`/`11.16.1`, patching `CVE-2026-50159`, `CVE-2026-41148`, `CVE-2026-41149`, `CVE-2026-71437`) | https://github.com/mermaid-js/mermaid |
| 8. Pomodoro timer | Built-in timers + Electron `Notification` | Built-in | MIT (Electron) | 0 extra | Yes | Covered by Electron | — |
| 9. Word counter | Built-in `Intl.Segmenter` | Built-in (Chromium ICU) | MIT / Unicode ICU | 0 extra | Yes | Built-in | — |
| 10. Translator | Installed local Ollama model (e.g. `qwen3:4b-instruct-2507-q4_K_M`) | Local model (`docs/ai/THIRD_PARTY_LICENSES.md`) | Apache-2.0 (model-dependent; UI reports active model's licence) | 0 extra | Yes | Local inference only | — |
| Schema validator (all) | `ajv` | `8.20.0` installed / `8.21.0` latest | MIT (`fast-uri` BSD-3-Clause; `fast-deep-equal`, `require-from-string`, `json-schema-traverse` MIT) | `1.00 MB` | Yes | 0 OSV vulns on `8.20.0` & `8.21.0` | https://github.com/ajv-validator/ajv |

