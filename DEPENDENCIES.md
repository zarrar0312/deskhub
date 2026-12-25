# Dependencies

Every tool and package used by Deskhub, pinned to an exact version (`save-exact=true`).
Runtime dependencies are strictly **React** and **ReactDOM** only (rule `R-DEP-05`). Everything else is a build or test tool.

## Portable Toolchain (not installed globally)

| Tool | Exact Version | Release Date | Source URL | SHA-256 | Reason |
|---|---|---|---|---|---|
| Node.js (win-x64 zip) | `26.13.0` | 2026-10-28 | https://nodejs.org/dist/v26.13.0/node-v26.13.0-win-x64.zip | `dcc60d59a0746999f99064a01c020445d54d84228c691cdbf25b49ac3b59150a` | Project-local JavaScript runtime and npm (`11.20.0`) inside `tools\node\` |

## Runtime Dependencies (`dependencies`)

| Package | Exact Version | Release Date | Source URL | Reason |
|---|---|---|---|---|
| `react` | `19.3.1` | 2026-10-14 | https://registry.npmjs.org/react | Component-based shell interface |
| `react-dom` | `19.3.1` | 2026-10-14 | https://registry.npmjs.org/react-dom | Renders the React shell inside Electron |

## Development, Test, and Packaging Dependencies (`devDependencies`)

| Package | Exact Version | Release Date | Source URL | Reason |
|---|---|---|---|---|
| `electron` | `45.2.3` | 2026-11-04 | https://registry.npmjs.org/electron | Desktop window wrapper, Chromium engine, isolated per-profile sessions |
| `vite` | `8.3.6` | 2026-11-05 | https://registry.npmjs.org/vite | Bundles the React shell into static files in `dist/` |
| `@vitejs/plugin-react` | `6.2.1` | 2026-11-02 | https://registry.npmjs.org/@vitejs/plugin-react | JSX transform for React in Vite |
| `vitest` | `5.1.0` | 2026-11-02 | https://registry.npmjs.org/vitest | Unit and integration test runner |
| `@playwright/test` | `1.65.0` | 2026-11-05 | https://registry.npmjs.org/@playwright/test | Automated shell UI tests against Deskhub's own window only |
| `electron-builder` | `26.18.1` | 2026-10-26 | https://registry.npmjs.org/electron-builder | Produces Windows NSIS installer and portable `.exe` |

## Install Scripts Reviewed (`R-DEP-06`)

- `electron@45.2.3`: downloads the official Electron `v45.2.3` win32-x64 binary into `.cache\electron\` and extracts it into `node_modules\electron\dist\`.
- `electron-winstaller@5.4.0` (transitive dev dependency of `electron-builder`, not used for NSIS/portable): flagged by npm `install-scripts` (`select-7z-arch.js`); not approved and not needed.

## Security Audit (`npm audit`, `R-DEP-07`)

- Result: **6 moderate severity vulnerabilities** in `minimatch` (7.0.0 - 11.0.0) used only inside `electron-builder` (build-time packaging tool, not shipped inside the Deskhub `.exe`).
- Zero vulnerabilities in runtime dependencies (`react`, `react-dom`).
- Per rule `R-DEP-07`, `npm audit fix --force` was **not** run.
