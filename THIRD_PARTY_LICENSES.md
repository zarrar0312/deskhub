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
| FFmpeg (LGPL external CLI) | System / user-supplied | LGPL-2.1+ | https://ffmpeg.org/legal.html | Video trim/export via `ffmpeg-wrapper.js` (`D3`) | Separate binary if bundled |
