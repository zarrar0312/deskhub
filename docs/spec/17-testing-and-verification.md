---
file: 17-testing-and-verification.md
purpose: Test strategy, commands, fixtures, the DPI and theme matrix, and scripted checks for tokens and measurements.
depends_on: [00, 02, 03]
last_updated: 2026-12-29
---

# 17. Testing and Verification

## 1. Objective
No task is "done" until measured and verified. Reports quote real numbers.

## 2. Commands (never guess; discover first)
```powershell
cd c:\Users\ASUS\Desktop\deskhub
(Get-Content .\package.json -Raw | ConvertFrom-Json).scripts | Format-List   # list real scripts
npm run <build-script>        # use the real names found above
npx vitest run                # unit tests (Vitest 5.1.0)
npx playwright test           # end-to-end (Playwright 1.65.0); check playwright.config for the Electron project
npm audit --omit=dev          # dependency risk
```
If a script does not exist, say so and propose one; do not invent output.

## 3. Test layers
| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | pure logic: unread count, pill width math, marquee duration, scroll snap math, notification validation, AES-GCM round trip, version compare |
| End-to-end | Playwright with `_electron.launch` | real window: clicks, keyboard, bounding boxes, computed styles, screenshots |
| Static | PowerShell Select-String and the contrast script | tokens, fonts, spacing, colors |
| Manual | owner and NVDA | feel, motion, screen reader |
Playwright Electron skeleton:
```js
import { test, expect, _electron as electron } from "@playwright/test";
test("top bar cluster is aligned", async () => {
  const app = await electron.launch({ args: ["."] });
  const page = await app.firstWindow();
  const bell = page.getByRole("button", { name: /notifications/i });
  const refresh = page.getByRole("button", { name: "Refresh" });
  const [b, r] = [await bell.boundingBox(), await refresh.boundingBox()];
  expect(b.width).toBe(32); expect(b.height).toBe(32);
  expect(b.y + b.height / 2).toBeCloseTo(r.y + r.height / 2, 1);
  expect(r.x - (b.x + b.width)).toBe(8);
  await app.close();
});
```
Adapt selectors and launch arguments to the real project; read `playwright.config.*` first.

## 4. Static checks (run after every CSS change)
```powershell
$css = Get-ChildItem src\renderer -Recurse -Include *.css
# raw hex colors outside tokens.css
$css | Where-Object { $_.Name -ne 'tokens.css' } | Select-String -Pattern '#[0-9a-fA-F]{3,8}\b'
# off-scale font sizes
$css | Select-String -Pattern 'font-size:\s*(?!var\()'
# forbidden font weights
$css | Select-String -Pattern 'font-weight:\s*(700|800|900|bold)'
# gradients
$css | Select-String -Pattern 'gradient\('
# raw px in spacing (review hits)
$css | Select-String -Pattern '(padding|margin|gap)[^;]*\b\d+px'
```
Every hit in files touched by the task must be fixed or justified in the report.

## 5. Matrix (each in-scope component, each cell)
| Axis | Values |
|---|---|
| Theme | light, dark |
| Windows display scaling | 100%, 125%, 150% |
| Window size | 1024 x 640, 1366 x 768, 1920 x 1080 |
| State | default, hover, pressed, focus-visible, disabled, open, closing |
| Motion | normal, reduced |
| Input | mouse, keyboard only |

## 6. Fixtures (synthetic; never use real people's data)
Accounts: 1, 2, 3, 5, 12. Names: "Alex Morgan", "Priya Raghunathan Venkataraman Iyer-Sharma", "Zoe", "Łukasz Wiśniewski", "山田 太郎", "محمد علي". Emails use `@example.com`.
Notifications: counts 0, 1, 2, 10, 100; one with a 400-character body; one with a title of exactly 80 characters; one with `<b>bold</b>` text; one with an `http:` URL (must be nulled); one expired.
Network: online, offline, slow (3s), failing (500).

## 7. Measurement recipe (computed styles in Playwright)
```js
const s = await el.evaluate(n => { const c = getComputedStyle(n); return { fs:c.fontSize, fw:c.fontWeight, lh:c.lineHeight, color:c.color, bg:c.backgroundColor, br:c.borderRadius, pad:c.padding }; });
```
Report values as measured next to the spec value. For DPI scaling, launch the Electron app with `--force-device-scale-factor=1.25` or `1.5` as a Chromium switch (`args: [".", "--force-device-scale-factor=1.25"]`) and also confirm once on real Windows scaling.

## 8. Reference URLs
- Playwright Electron API: https://playwright.dev/docs/api/class-electron
- Playwright locators and assertions: https://playwright.dev/docs/locators
- Vitest: https://vitest.dev/guide/
- Electron automated testing: https://www.electronjs.org/docs/latest/tutorial/automated-testing
- Chromium switch `force-device-scale-factor`: https://peter.sh/experiments/chromium-command-line-switches/

## 9. Acceptance criteria for "done"
All of: static checks clean; unit tests pass; E2E for the component pass; matrix cells covered or listed as uncovered; no console errors or warnings introduced; report in the standard format (00 section 8).

## 10. Boundaries
Always: run before claiming; keep tests deterministic.
Ask first: adding test dependencies (axe, visual regression tools); committing screenshots.
Never: edit or delete existing tests to make them pass; skip failing tests; claim a pass from reading code.

## 11. Out of scope
Load or performance benchmarking beyond the motion checks in 07.
