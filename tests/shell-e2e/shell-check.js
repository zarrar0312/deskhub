// Shell end-to-end test using Playwright Electron support (Stages 5 & 8).
// Drives Deskhub's own shell window ONLY — never touches any real platform page (R-SCOPE-01).

const { _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'tests', 'screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

function assert(cond, message) {
  if (!cond) throw new Error(`SHELL_E2E_FAIL: ${message}`);
}

async function main() {
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-e2e-'));
  const electronApp = await electron.launch({
    args: [ROOT],
    env: { ...process.env, DESKHUB_ROOT_OVERRIDE: testRoot },
  });

  try {
    // Wait for main BrowserWindow and its shell WebContentsView
    const winInfo = await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) {
          const b = wins[0].getBounds();
          const min = wins[0].getMinimumSize();
          return { width: b.width, height: b.height, minWidth: min[0], minHeight: min[1], title: wins[0].getTitle() };
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      return null;
    });

    assert(winInfo !== null, 'Main window opened and became visible');
    assert(winInfo.width === 1280 && winInfo.height === 800, `Expected 1280x800, got ${winInfo.width}x${winInfo.height}`);
    assert(winInfo.minWidth === 960 && winInfo.minHeight === 600, `Expected min 960x600, got ${winInfo.minWidth}x${winInfo.minHeight}`);
    assert(winInfo.title === 'Deskhub', `Expected title Deskhub, got ${winInfo.title}`);

    // Find the shell WebContentsView page via Playwright windows()
    const pages = electronApp.windows();
    assert(pages.length > 0, 'Shell WebContentsView available to Playwright');
    const page = pages[0];
    await page.waitForSelector('.platform-card', { timeout: 10000 });

    // A-L3: 7 enabled platform boxes on Home
    const cardCount = await page.locator('.platform-card').count();
    assert(cardCount === 7, `Expected 7 platform cards, got ${cardCount}`);

    // Check no "Router" visible anywhere
    const bodyText = await page.locator('body').innerText();
    assert(!bodyText.includes('Router'), 'Working name Router must not appear');

    // Screenshot: Home Dark
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'stage05-home-dark-100.png') });

    // A-L2: Collapse and expand sidebar
    const collapseBtn = page.getByRole('button', { name: 'Collapse navigation' });
    await collapseBtn.click();
    const isCollapsed = await page.locator('.sidebar.collapsed').count();
    assert(isCollapsed === 1, 'Sidebar collapsed');
    await page.getByRole('button', { name: 'Expand navigation' }).click();

    // Open Settings, switch to Light theme, verify instant apply
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.waitForSelector('.settings-content');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'stage05-settings-dark-100.png') });

    await page.getByRole('radio', { name: 'Light' }).click();
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'light', null, { timeout: 5000 });
    const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    assert(themeAttr === 'light', `Expected light theme, got ${themeAttr}`);

    await page.getByRole('button', { name: 'Home' }).click();
    await page.waitForSelector('.platform-card');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'stage05-home-light-100.png') });

    // Verify settings persisted to disk and log has no forbidden strings
    const settingsFile = JSON.parse(fs.readFileSync(path.join(testRoot, 'settings', 'app-settings.json'), 'utf8'));
    assert(settingsFile.appearance.theme === 'light', 'Light theme persisted to app-settings.json');

    const logFiles = fs.readdirSync(path.join(testRoot, 'logs')).filter((f) => f.endsWith('.log'));
    assert(logFiles.length === 1, 'Daily log file created');
    const logContent = fs.readFileSync(path.join(testRoot, 'logs', logFiles[0]), 'utf8');
    assert(logContent.includes('| INFO | app.start |'), 'app.start logged in exact format');

    console.log('SHELL_E2E_PASS', JSON.stringify({ winInfo, cardCount, themeAttr, logLines: logContent.trim().split('\n').length }));
  } finally {
    await electronApp.close();
    try { fs.rmSync(testRoot, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
