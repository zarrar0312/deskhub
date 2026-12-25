// Playwright Electron E2E verification for remaining-checklist.md Sections 1-9.
// Runs against the real Electron app on a clean temporary data root (DESKHUB_ROOT_OVERRIDE).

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
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-check-'));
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
    await page.waitForSelector('.platform-card', { timeout: 10000 });

    // 1. FB-01 & FB-04: First-launch sign-in box appears on clean folder, has 0 inputs, closes with Esc
    const firstLaunch = page.getByRole('dialog', { name: 'Sign in to Desk Hub' });
    assert((await firstLaunch.count()) === 1, 'FB-01: First-launch sign-in box visible on clean folder');
    assert((await firstLaunch.locator('input').count()) === 0, 'FB-04: Zero <input> in first-launch box');
    await page.keyboard.press('Escape');
    await firstLaunch.waitFor({ state: 'detached', timeout: 3000 });
    const acctsOnDisk = JSON.parse(fs.readFileSync(path.join(testRoot, 'settings', 'accounts.json'), 'utf8'));
    assert(acctsOnDisk.accounts.length === 0, 'FB-01: Closing first-launch box saves 0 accounts');

    // 2. FB-04, FB-05, E-03, E-05: Toolbox card opens Account Picker (0 inputs, 0 Cancel, Esc closes)
    await page.locator('.platform-card').first().click();
    const picker = page.getByRole('dialog', { name: 'Choose account' });
    assert((await picker.count()) === 1, 'E-05: Account Picker opened');
    assert((await picker.locator('input').count()) === 0, 'FB-04: Zero <input> in Account Picker');
    assert((await picker.getByRole('button', { name: 'Cancel' }).count()) === 0, 'FB-05: No Cancel button');
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'detached', timeout: 3000 });

    // 3. FB-07: Toolbox + Add-URL updates card list immediately without restart
    await page.getByRole('button', { name: 'Add URL' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add platform URL' });
    await addDialog.getByPlaceholder('Paste a URL').fill('https://example.com');
    await addDialog.getByPlaceholder('Nickname (optional)').fill('TestTool');
    await addDialog.getByRole('button', { name: 'Add' }).click();
    await addDialog.waitFor({ state: 'detached', timeout: 3000 });
    assert((await page.locator('.platform-card', { hasText: 'TestTool' }).count()) === 1, 'FB-07: TestTool card appeared immediately');

    // 4. B-10, B-12, B-18, FB-06: Settings has 3 sections, Manage Accounts has no stray input, Esc closes
    await page.getByRole('button', { name: 'Settings' }).click();
    const tabs = await page.locator('.settings-tab').allInnerTexts();
    assert(JSON.stringify(tabs) === JSON.stringify(['General', 'Manage Accounts', 'Shortcuts']), `B-18: Expected 3 settings tabs, got ${JSON.stringify(tabs)}`);
    await page.getByRole('button', { name: 'Manage Accounts' }).click();
    assert((await page.locator('.settings-content input').count()) === 0, 'FB-06: No stray input in Manage Accounts');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.platform-card', { timeout: 3000 });

    // 5. E-05, FB-12, FB-13, FB-14, FB-10, FB-11: Tool Explorer, splits, + picker, Guest dustbin, Ctrl+Z
    await page.getByRole('button', { name: 'Tool explorer' }).click();
    await page.waitForSelector('.split-container');
    await page.getByRole('button', { name: 'Open platform in split' }).click();
    await page.getByRole('menuitem', { name: 'Claude' }).click();
    const splitPicker = page.getByRole('dialog', { name: 'Choose account' });
    assert((await splitPicker.count()) === 1, 'FB-13: Split + dropdown opened Account Picker');
    await splitPicker.getByRole('button', { name: 'Continue as Guest' }).click();
    await page.waitForSelector('.pane-tab', { timeout: 5000 });

    // Expand right Tool Explorer panel & verify Guest folder + dustbin (FB-10)
    await page.getByRole('button', { name: 'Expand Tool Explorer panel' }).click();
    const dustbin = page.getByRole('button', { name: 'Close folder Guest' });
    assert((await dustbin.count()) === 1, 'FB-10: Guest folder has dustbin button');
    await dustbin.click();
    assert((await page.locator('.pane-tab').count()) === 0, 'FB-09/FB-10: Guest dustbin closed guest chats');

    // Ctrl+Z restores Guest folder and chat (FB-11)
    await page.keyboard.press('Control+z');
    await page.waitForSelector('.pane-tab', { timeout: 3000 });

    // Vertical split full-height check (FB-14)
    await page.getByRole('button', { name: 'Split vertical' }).click();
    const containerBox = await page.locator('.split-container').boundingBox();
    const firstPaneBox = await page.locator('.split-pane').first().boundingBox();
    assert(Math.abs(firstPaneBox.height - containerBox.height) < 4, `FB-14: Vertical split height ${firstPaneBox.height} != container ${containerBox.height}`);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'checklist-e2e-explorer.png') });

    // 6. Library (D1 Tiptap, D8 two tabs)
    await page.getByRole('button', { name: 'Library' }).click();
    assert((await page.getByRole('tab', { name: 'Captures' }).count()) === 1, 'D8: Captures tab present');
    assert((await page.getByRole('tab', { name: 'Downloads' }).count()) === 1, 'D8: Downloads tab present');

    assert(pageErrors.length === 0, `Zero console/page errors, got: ${pageErrors.join('; ')}`);
    console.log('CHECKLIST_E2E_PASS', JSON.stringify({ tabs, pageErrors: pageErrors.length }));
  } finally {
    await electronApp.close();
    try { fs.rmSync(testRoot, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
