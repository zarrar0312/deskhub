// Playwright Electron E2E + Visual Inspection script for Page 4 Picker/RAM (03) & Page 5 Models (04)
// Captures screenshots at 1280x800 wide and 360x700 narrow and checks zero horizontal overflow.

const { _electron: electron } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'tests', 'screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E_FAIL: ${msg}`);
}

async function main() {
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-p5-e2e-'));
  const electronApp = await electron.launch({
    args: [ROOT],
    env: { ...process.env, DESKHUB_ROOT_OVERRIDE: testRoot },
  });

  const pageErrors = [];
  try {
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    });

    const page = electronApp.windows()[0];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.waitForSelector('.scrim', { timeout: 4000 }).catch(() => {});
    if (await page.locator('.scrim').count()) {
      await page.getByRole('button', { name: 'Continue as Guest' }).click();
      await page.locator('.scrim').waitFor({ state: 'detached', timeout: 4000 });
    }

    // 1. Check Page 4 (Local AI): Model Picker under input + "AI models: 0 GB" (no "Budget" text)
    await page.getByRole('button', { name: 'Local AI' }).click();
    await page.waitForSelector('[data-testid="chat-model-picker"]', { timeout: 10000 });
    const ramText = await page.getByTestId('ai-ram-usage').innerText();
    assert(ramText === 'AI models: 0 GB', `Expected "AI models: 0 GB", got "${ramText}"`);
    const bodyTextP4 = await page.evaluate(() => document.body.innerText);
    assert(!bodyTextP4.includes('RAM Used by AI') && !bodyTextP4.includes('Budget'), 'Page 4 still contains old Budget text');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'page4-picker-and-ram.png') });

    // 2. Navigate to Page 5 (AI Models) wide 1280x800
    await page.getByRole('button', { name: 'AI Models' }).click();
    await page.waitForSelector('[data-testid="page5-model-list"]', { timeout: 10000 });

    const cardCount = await page.locator('[data-testid^="page5-card-"]').count();
    assert(cardCount === 18, `Expected 18 models on Page 5, got ${cardCount}`);

    // Verify all 5 Page 5 tabs are enabled and open their real panels
    for (const id of ['mcp', 'skills', 'plugins', 'connectors']) {
      const btn = page.getByTestId(`page5-tab-${id}`);
      assert(!(await btn.isDisabled()), `Expected ${id} tab to be enabled`);
    }

    await page.getByTestId('page5-tab-mcp').click();
    await page.waitForSelector('[data-testid="page5-mcp-list"]', { timeout: 5000 });
    const mcpCount = await page.locator('[data-testid^="mcp-card-"]').count();
    assert(mcpCount === 10, `Expected 10 MCP server cards, got ${mcpCount}`);

    await page.getByTestId('page5-tab-skills').click();
    await page.waitForSelector('[data-testid="page5-skills-list"]', { timeout: 5000 });
    const skillCount = await page.locator('[data-testid^="skill-card-"]').count();
    assert(skillCount === 10, `Expected 10 bundled skill cards, got ${skillCount}`);

    await page.getByTestId('page5-tab-plugins').click();
    await page.waitForSelector('[data-testid="page5-plugins-list"]', { timeout: 5000 });
    const pluginCount = await page.locator('[data-testid^="plugin-card-"]').count();
    assert(pluginCount === 10, `Expected 10 built-in plugin cards, got ${pluginCount}`);

    // Real Add -> Working -> Turn Off -> Turn On -> Delete cycle inside Electron on spreadsheet-maker (write-excel-file)
    await page.getByTestId('plugin-add-spreadsheet-maker').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="plugin-state-spreadsheet-maker"]')?.textContent === 'Working',
      { timeout: 10000 },
    );
    await page.getByTestId('plugin-toggle-spreadsheet-maker').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="plugin-state-spreadsheet-maker"]')?.textContent === 'Installed (Off)',
      { timeout: 5000 },
    );
    await page.getByTestId('plugin-toggle-spreadsheet-maker').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="plugin-state-spreadsheet-maker"]')?.textContent === 'Working',
      { timeout: 10000 },
    );
    await page.getByTestId('plugin-delete-spreadsheet-maker').click();
    await page.getByTestId('plugin-confirm-delete-btn').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="plugin-state-spreadsheet-maker"]')?.textContent === 'Available',
      { timeout: 5000 },
    );

    await page.getByTestId('page5-tab-connectors').click();
    await page.waitForSelector('[data-testid="page5-connectors-list"]', { timeout: 5000 });
    const connectorCount = await page.locator('[data-testid^="connector-card-"]').count();
    assert(connectorCount === 10, `Expected 10 connector cards, got ${connectorCount}`);
    const gmailState = await page.getByTestId('connector-state-gmail').innerText();
    const obsidianState = await page.getByTestId('connector-state-obsidian').innerText();
    assert(gmailState === 'Not set up', `Expected gmail state "Not set up", got "${gmailState}"`);
    assert(obsidianState === 'Not connected', `Expected obsidian state "Not connected", got "${obsidianState}"`);

    await page.getByTestId('page5-tab-models').click();
    await page.waitForSelector('[data-testid="page5-model-list"]', { timeout: 5000 });

    // Verify Download confirm modal & Esc close on small model
    await page.locator('[data-testid="page5-card-qwen3.5:2b"] button', { hasText: 'Download' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.waitFor({ timeout: 3000 });
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached', timeout: 3000 });

    // Verify Red (Not suitable) model requires tickbox before Start Download is enabled
    await page.locator('[data-testid="page5-card-qwen3.5:35b"] button', { hasText: 'Download' }).click();
    const dlgRed = page.getByRole('dialog');
    await dlgRed.waitFor({ timeout: 3000 });
    const startBtn = dlgRed.getByRole('button', { name: 'Start Download' });
    assert(await startBtn.isDisabled(), 'Expected Start Download disabled before Red checkbox');
    await dlgRed.locator('input[type="checkbox"]').check();
    assert(!(await startBtn.isDisabled()), 'Expected Start Download enabled after Red checkbox');
    await page.keyboard.press('Escape');
    await dlgRed.waitFor({ state: 'detached', timeout: 3000 });

    await page.locator('.mgmt-content').evaluate((el) => { el.scrollTop = 0; });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'page5-models-wide.png') });

    // 3. Test narrow layout (360x700) for zero horizontal overflow
    await page.setViewportSize({ width: 360, height: 700 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'page5-models-narrow-360.png') });
    assert(
      overflow.scrollWidth <= overflow.clientWidth + 2,
      `Horizontal overflow at 360px: scrollWidth=${overflow.scrollWidth} > clientWidth=${overflow.clientWidth}`,
    );

    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(' | ')}`);
    console.log('PAGE5_AND_VISUAL_E2E_PASS', { cardCount, ramText, overflow });
  } finally {
    await electronApp.close();
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
